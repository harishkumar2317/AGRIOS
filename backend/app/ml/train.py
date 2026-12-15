"""Training script for the AgriOS plant-disease classifier.

This is a *standalone script* for retraining / fine-tuning on a local
PlantVillage-style dataset. It is intentionally independent of the API
runtime: run it manually when you want a new checkpoint.

Expected dataset layout (``image_folder`` format, one folder per class)::

    data/
      train/
        Tomato___Late_blight/xxx.png
        Tomato___healthy/yyy.png
        ...
      val/
        Tomato___Late_blight/...
        ...

If only a single ``data/<class>/`` tree is given, a stratified train/val
split (``--val-split``, default 0.2) is created automatically.

Example::

    python -m app.ml.train --data-dir data --arch mobilenet_v3_small \
        --epochs 12 --batch-size 32 --out ml_artifacts/run1

Outputs inside ``--out``:
    checkpoints/best.pt, checkpoints/last.pt
    metrics.csv            (per-epoch train/val loss + accuracy)
    labels.txt             (class index -> label, one per line)
    summary.json           (run configuration + best metrics)
"""
from __future__ import annotations

import argparse
import csv
import json
import random
import time
from dataclasses import dataclass, field
from pathlib import Path

import torch
import torch.nn as nn
from torch.utils.data import DataLoader, random_split
from torchvision import datasets, models, transforms

# ---------------------------------------------------------------------------
# Classifiers available through torchvision (ImageNet-pretrained backbones)
# ---------------------------------------------------------------------------
ARCHITECTURES = {
    "mobilenet_v3_small": lambda num_classes: models.mobilenet_v3_small(
        weights=models.MobileNet_V3_Small_Weights.DEFAULT, num_classes=num_classes
    ),
    "efficientnet_b0": lambda num_classes: models.efficientnet_b0(
        weights=models.EfficientNet_B0_Weights.DEFAULT, num_classes=num_classes
    ),
}


@dataclass
class RunConfig:
    data_dir: Path
    out_dir: Path
    arch: str = "mobilenet_v3_small"
    epochs: int = 12
    batch_size: int = 32
    lr: float = 3e-4
    weight_decay: float = 1e-4
    num_workers: int = 2
    seed: int = 42
    val_split: float = 0.2
    image_size: int = 224
    resume: Path | None = None
    history: list[dict] = field(default_factory=list)


def build_transforms(train: bool) -> transforms.Compose:
    """MobileNet-friendly augmentation for train, deterministic eval for val."""
    normalize = transforms.Normalize(
        mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]
    )
    if train:
        return transforms.Compose(
            [
                transforms.RandomResizedCrop(224, scale=(0.7, 1.0)),
                transforms.RandomHorizontalFlip(),
                transforms.RandomRotation(15),
                transforms.ColorJitter(0.2, 0.2, 0.2, 0.05),
                transforms.ToTensor(),
                normalize,
            ]
        )
    return transforms.Compose(
        [
            transforms.Resize(256),
            transforms.CenterCrop(224),
            transforms.ToTensor(),
            normalize,
        ]
    )


def build_dataloaders(cfg: RunConfig) -> tuple[DataLoader, DataLoader, list[str]]:
    root = Path(cfg.data_dir)
    train_root = root / "train"
    val_root = root / "val"

    if train_root.is_dir() and val_root.is_dir():
        train_ds = datasets.ImageFolder(train_root, transform=build_transforms(True))
        val_ds = datasets.ImageFolder(val_root, transform=build_transforms(False))
        if train_ds.classes != val_ds.classes:  # pragma: no cover - data problem
            raise SystemExit("train/ and val/ folder class lists differ.")
        classes = train_ds.classes
    elif root.is_dir():
        full = datasets.ImageFolder(root, transform=build_transforms(True))
        classes = full.classes
        n_val = int(len(full) * cfg.val_split)
        n_train = len(full) - n_val
        generator = torch.Generator().manual_seed(cfg.seed)
        train_ds, val_ds = random_split(
            full, [n_train, n_val], generator=generator
        )
        # val subset should use deterministic transforms
        val_ds.dataset.transform = build_transforms(False)
    else:  # pragma: no cover - CLI validation
        raise SystemExit(f"Dataset not found at {root}")

    train_loader = DataLoader(
        train_ds,
        batch_size=cfg.batch_size,
        shuffle=True,
        num_workers=cfg.num_workers,
        pin_memory=True,
    )
    val_loader = DataLoader(
        val_ds,
        batch_size=cfg.batch_size,
        shuffle=False,
        num_workers=cfg.num_workers,
        pin_memory=True,
    )
    return train_loader, val_loader, classes


def build_model(arch: str, num_classes: int) -> nn.Module:
    if arch not in ARCHITECTURES:  # pragma: no cover - CLI validation
        raise SystemExit(f"Unknown architecture '{arch}'. Choices: {list(ARCHITECTURES)}")
    return ARCHITECTURES[arch](num_classes)


def run_epoch(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    optimizer: torch.optim.Optimizer | None,
    device: torch.device,
) -> tuple[float, float]:
    training = optimizer is not None
    model.train(training)
    total_loss = 0.0
    correct = 0
    total = 0
    with torch.set_grad_enabled(training):
        for images, targets in loader:
            images = images.to(device, non_blocking=True)
            targets = targets.to(device, non_blocking=True)
            logits = model(images)
            loss = criterion(logits, targets)
            if training:
                optimizer.zero_grad(set_to_none=True)
                loss.backward()
                optimizer.step()
            total_loss += float(loss.item()) * images.size(0)
            correct += int((logits.argmax(dim=1) == targets).sum().item())
            total += images.size(0)
    return total_loss / max(1, total), correct / max(1, total)


def train(cfg: RunConfig) -> dict:
    torch.manual_seed(cfg.seed)
    random.seed(cfg.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    train_loader, val_loader, classes = build_dataloaders(cfg)
    model = build_model(cfg.arch, len(classes)).to(device)
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(
        model.parameters(), lr=cfg.lr, weight_decay=cfg.weight_decay
    )
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=max(1, cfg.epochs)
    )

    out = Path(cfg.out_dir)
    ckpt_dir = out / "checkpoints"
    ckpt_dir.mkdir(parents=True, exist_ok=True)

    best_val_acc = -1.0
    history: list[dict] = []

    for epoch in range(1, cfg.epochs + 1):
        started = time.time()
        train_loss, train_acc = run_epoch(
            model, train_loader, criterion, optimizer, device
        )
        val_loss, val_acc = run_epoch(model, val_loader, criterion, None, device)
        scheduler.step()

        row = {
            "epoch": epoch,
            "train_loss": round(train_loss, 4),
            "train_acc": round(train_acc, 4),
            "val_loss": round(val_loss, 4),
            "val_acc": round(val_acc, 4),
            "lr": scheduler.get_last_lr()[0],
            "seconds": round(time.time() - started, 1),
        }
        history.append(row)
        print(
            f"epoch {epoch:03d}  train_loss={row['train_loss']} "
            f"train_acc={row['train_acc']}  val_loss={row['val_loss']} "
            f"val_acc={row['val_acc']}"
        )

        payload = {
            "arch": cfg.arch,
            "classes": classes,
            "epoch": epoch,
            "model_state": model.state_dict(),
            "optimizer_state": optimizer.state_dict(),
            "val_acc": val_acc,
        }
        torch.save(payload, ckpt_dir / "last.pt")
        if val_acc > best_val_acc:
            best_val_acc = val_acc
            torch.save(payload, ckpt_dir / "best.pt")

        _write_metrics(out / "metrics.csv", history)

    (out / "labels.txt").write_text("\n".join(classes), encoding="utf-8")
    summary = {
        "arch": cfg.arch,
        "classes": len(classes),
        "epochs": cfg.epochs,
        "best_val_acc": round(best_val_acc, 4),
        "data_dir": str(cfg.data_dir),
    }
    (out / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"best val accuracy: {best_val_acc:.4f}  ->  {ckpt_dir / 'best.pt'}")
    return summary


def _write_metrics(path: Path, history: list[dict]) -> None:
    if not history:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(history[0].keys()))
        writer.writeheader()
        writer.writerows(history)


def parse_args(argv: list[str] | None = None) -> RunConfig:
    p = argparse.ArgumentParser(description="Train the AgriOS disease classifier.")
    p.add_argument("--data-dir", type=Path, required=True, help="PlantVillage image_folder root")
    p.add_argument("--out", type=Path, default=Path("ml_artifacts/run"), help="Output directory")
    p.add_argument("--arch", choices=sorted(ARCHITECTURES), default="mobilenet_v3_small")
    p.add_argument("--epochs", type=int, default=12)
    p.add_argument("--batch-size", type=int, default=32)
    p.add_argument("--lr", type=float, default=3e-4)
    p.add_argument("--weight-decay", type=float, default=1e-4)
    p.add_argument("--num-workers", type=int, default=2)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--val-split", type=float, default=0.2)
    args = p.parse_args(argv)
    return RunConfig(
        data_dir=args.data_dir,
        out_dir=args.out,
        arch=args.arch,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        weight_decay=args.weight_decay,
        num_workers=args.num_workers,
        seed=args.seed,
        val_split=args.val_split,
    )


def main(argv: list[str] | None = None) -> int:
    cfg = parse_args(argv)
    train(cfg)
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
