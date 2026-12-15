import type { LocalisedDict } from "@/lib/use-labels";

/** Module-scoped bilingual strings for the disease detection page. */
export interface DiseaseLabels {
  title: string;
  subtitle: string;
  tabScan: string;
  tabHistory: string;
  tabKnowledge: string;

  modelReady: string;
  modelClasses: string;
  modelAccuracy: string;
  modelTrainedOn: string;
  limitations: string;
  showLimitations: string;
  hideLimitations: string;

  notConfiguredTitle: string;
  notConfiguredBody: string;
  notConfiguredHow: string;

  uploadTitle: string;
  uploadHint: string;
  browse: string;
  removeImage: string;
  cropLabel: string;
  cropPlaceholder: string;
  run: string;
  running: string;
  runningHint: string;

  resultEmpty: string;
  resultEmptyHint: string;
  confidence: string;
  detectedCrop: string;
  symptoms: string;
  causes: string;
  nextSteps: string;
  top3: string;
  aiScreening: string;
  healthy: string;
  notHealthy: string;

  historyEmpty: string;
  historyEmptyHint: string;
  demoRecord: string;
  openDetails: string;

  knowledgeEmpty: string;
  knowledgeEmptyHint: string;
  scanFirst: string;
}

export const diseaseLabels: LocalisedDict<DiseaseLabels> = {
  en: {
    title: "AI Crop Disease Detection",
    subtitle:
      "Screen a leaf photo against the trained model. A screening aid only — never a final diagnosis.",
    tabScan: "New scan",
    tabHistory: "History",
    tabKnowledge: "Knowledge",

    modelReady: "Detection model ready",
    modelClasses: "classes",
    modelAccuracy: "Reported accuracy",
    modelTrainedOn: "Trained on",
    limitations: "Limitations",
    showLimitations: "Show limitations",
    hideLimitations: "Hide limitations",

    notConfiguredTitle: "Disease model not configured",
    notConfiguredBody:
      "No trained model is loaded on the backend, so AgriOS will not show a prediction — it will not invent one either. Upload and detection stay disabled until a model is available.",
    notConfiguredHow:
      "To configure the model, run python scripts/download_model.py in the backend folder, then restart the API server.",

    uploadTitle: "Upload a leaf photo",
    uploadHint: "Drag and drop a photo, or browse. JPEG, PNG, WebP or BMP up to 5 MB.",
    browse: "Browse files",
    removeImage: "Remove image",
    cropLabel: "Crop (optional)",
    cropPlaceholder: "Select a crop",
    run: "Run detection",
    running: "Analysing the image…",
    runningHint: "The first inference can take about 20 seconds. Keep this tab open.",

    resultEmpty: "No result yet",
    resultEmptyHint: "Upload a photo and run detection to see the screening result here.",
    confidence: "Confidence",
    detectedCrop: "Detected crop",
    symptoms: "Symptoms",
    causes: "Possible causes",
    nextSteps: "Recommended next steps",
    top3: "Top 3 predictions",
    aiScreening: "AI screening",
    healthy: "Looks healthy",
    notHealthy: "Disease detected",

    historyEmpty: "No scans yet",
    historyEmptyHint: "Run your first detection and it will appear here.",
    demoRecord: "Demo record",
    openDetails: "Details",

    knowledgeEmpty: "No disease selected",
    knowledgeEmptyHint: "Run a detection first — the knowledge base entry for the detected disease appears here.",
    scanFirst: "Run a scan first",
  },
  ta: {
    title: "AI பயிர் நோய் கண்டறிதல்",
    subtitle:
      "பயிற்சி பெற்ற மாதிரியுடன் இலைப் புகைப்படத்தை ஒப்பிட்டுப் பாருங்கள். இது ஒரு திரையீட்டு உதவி மட்டுமே — இறுதிக் கண்டறிதல் அல்ல.",
    tabScan: "புதிய ஸ்கேன்",
    tabHistory: "வரலாறு",
    tabKnowledge: "அறிவுக் களஞ்சியம்",

    modelReady: "கண்டறியும் மாதிரி தயார்",
    modelClasses: "வகைகள்",
    modelAccuracy: "தெரிவிக்கப்பட்ட துல்லியம்",
    modelTrainedOn: "பயிற்சி தரவு",
    limitations: "வரம்புகள்",
    showLimitations: "வரம்புகளைக் காட்டு",
    hideLimitations: "வரம்புகளை மறை",

    notConfiguredTitle: "நோய் மாதிரி கட்டமைக்கப்படவில்லை",
    notConfiguredBody:
      "பின்தளத்தில் பயிற்சி பெற்ற மாதிரி ஏற்றப்படவில்லை, எனவே AgriOS முன்கணிப்பைக் காட்டாது — அதைக் கற்பனையாகவும் உருவாக்காது. மாதிரி கிடைக்கும் வரை பதிவேற்றம் முடக்கப்பட்டிருக்கும்.",
    notConfiguredHow:
      "மாதிரியைக் கட்டமைக்க, பின்தளக் கோப்புறையில் python scripts/download_model.py என்பதை இயக்கி, API சேவையகத்தை மறுதொடக்கம் செய்யுங்கள்.",

    uploadTitle: "இலைப் புகைப்படத்தைப் பதிவேற்றவும்",
    uploadHint: "புகைப்படத்தை இழுத்து விடுங்கள் அல்லது உலாவுங்கள். JPEG, PNG, WebP அல்லது BMP — 5 MB வரை.",
    browse: "கோப்புகளை உலாவு",
    removeImage: "படத்தை நீக்கு",
    cropLabel: "பயிர் (விருப்பம்)",
    cropPlaceholder: "பயிரைத் தேர்ந்தெடுக்கவும்",
    run: "கண்டறிதலை இயக்கு",
    running: "படத்தை பகுப்பாய்வு செய்கிறது…",
    runningHint: "முதல் பகுப்பாய்வு சுமார் 20 வினாடிகள் ஆகலாம். இந்த தாவலைத் திறந்தே வையுங்கள்.",

    resultEmpty: "முடிவு இன்னும் இல்லை",
    resultEmptyHint: "புகைப்படத்தைப் பதிவேற்றி கண்டறிதலை இயக்குங்கள் — முடிவு இங்கே தோன்றும்.",
    confidence: "நம்பகத்தன்மை",
    detectedCrop: "கண்டறியப்பட்ட பயிர்",
    symptoms: "அறிகுறிகள்",
    causes: "சாத்தியமான காரணங்கள்",
    nextSteps: "பரிந்துரைக்கப்பட்ட அடுத்த படிகள்",
    top3: "முதல் 3 முன்கணிப்புகள்",
    aiScreening: "AI திரையீடு",
    healthy: "ஆரோக்கியமாகத் தெரிகிறது",
    notHealthy: "நோய் கண்டறியப்பட்டது",

    historyEmpty: "ஸ்கேன்கள் இல்லை",
    historyEmptyHint: "உங்கள் முதல் கண்டறிதலை இயக்குங்கள் — இங்கே தோன்றும்.",
    demoRecord: "மாதிரிப் பதிவு",
    openDetails: "விவரங்கள்",

    knowledgeEmpty: "நோய் தேர்ந்தெடுக்கப்படவில்லை",
    knowledgeEmptyHint: "முதலில் ஒரு ஸ்கேனை இயக்குங்கள் — கண்டறியப்பட்ட நோயின் அறிவுக் களஞ்சியம் இங்கே தோன்றும்.",
    scanFirst: "முதலில் ஸ்கேன் செய்யுங்கள்",
  },
};
