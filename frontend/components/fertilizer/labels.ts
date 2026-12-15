import type { LocalisedDict } from "@/lib/use-labels";

/** Module-scoped bilingual strings for the fertilizer planner page. */
export interface FertilizerLabels {
  title: string;
  subtitle: string;

  formTitle: string;
  formHint: string;
  cropLabel: string;
  cropPlaceholder: string;
  customCropLabel: string;
  customCropPlaceholder: string;
  stageLabel: string;
  stagePlaceholder: string;
  phLabel: string;
  nLabel: string;
  pLabel: string;
  kLabel: string;
  unitsNote: string;
  soilTestNote: string;
  submit: string;
  submitting: string;

  resultEmpty: string;
  resultEmptyHint: string;
  nutrientStatus: string;
  nutrientStatusHint: string;
  guidance: string;
  guidanceHint: string;
  source: string;
  notes: string;
  missingFields: string;
  disclaimer: string;

  savedTitle: string;
  savedHint: string;
  savedEmpty: string;
  savedEmptyHint: string;

  referenceTitle: string;
  referenceHint: string;
}

export const fertilizerLabels: LocalisedDict<FertilizerLabels> = {
  en: {
    title: "Fertilizer Planner",
    subtitle:
      "Build a stage-wise fertilizer plan from your soil test values, cited against the bundled reference tables.",
    formTitle: "Soil and crop inputs",
    formHint: "Every value below comes from your own soil test report — nothing is guessed.",
    cropLabel: "Crop",
    cropPlaceholder: "Select a crop",
    customCropLabel: "Crop name",
    customCropPlaceholder: "e.g. Tomato",
    stageLabel: "Growth stage",
    stagePlaceholder: "Select the current stage",
    phLabel: "Soil pH",
    nLabel: "Nitrogen (N)",
    pLabel: "Phosphorus (P)",
    kLabel: "Potassium (K)",
    unitsNote:
      "Enter values exactly as printed on the lab report. AgriOS reports N in kg/ha and P and K in ppm in the results.",
    soilTestNote:
      "Values should come from a recent soil test. Leave N, P or K blank to let the plan fall back to the published baseline (it will be flagged).",
    submit: "Build fertilizer plan",
    submitting: "Building plan…",

    resultEmpty: "No plan yet",
    resultEmptyHint: "Fill in the soil values above and build your first fertilizer plan.",
    nutrientStatus: "Nutrient status",
    nutrientStatusHint: "How each value compares with the reference range for this crop.",
    guidance: "Stage-wise guidance",
    guidanceHint: "Reference recommendations — adjust to your field and local advice.",
    source: "Source",
    notes: "Notes",
    missingFields: "Missing from your input",
    disclaimer:
      "Guidance is reference-based, not a prescription. Confirm rates against a local soil test and your extension officer before buying or applying fertilizer.",

    savedTitle: "Saved plans",
    savedHint: "Plans generated for the selected farm.",
    savedEmpty: "No saved plans yet",
    savedEmptyHint: "Build a plan above and it will be listed here.",

    referenceTitle: "Bundled reference table",
    referenceHint: "The published reference data AgriOS used, shown verbatim.",
  },
  ta: {
    title: "உரத் திட்டம்",
    subtitle:
      "உங்கள் மண் சோதனை மதிப்புகளின் அடிப்படையில், குறிப்பிடப்பட்ட குறிப்பு அட்டவணைகளுடன் நிலைவாரியான உரத் திட்டத்தை உருவாக்குங்கள்.",
    formTitle: "மண் மற்றும் பயிர் உள்ளீடுகள்",
    formHint: "கீழே உள்ள ஒவ்வொரு மதிப்பும் உங்கள் சொந்த மண் சோதனை அறிக்கையில் இருந்து வருகிறது — எதுவும் யூகிக்கப்படவில்லை.",
    cropLabel: "பயிர்",
    cropPlaceholder: "பயிரைத் தேர்ந்தெடுக்கவும்",
    customCropLabel: "பயிர் பெயர்",
    customCropPlaceholder: "எ.கா. தக்காளி",
    stageLabel: "வளர்ச்சி நிலை",
    stagePlaceholder: "தற்போதைய நிலையைத் தேர்ந்தெடுக்கவும்",
    phLabel: "மண் pH",
    nLabel: "நைட்ரஜன் (N)",
    pLabel: "பாஸ்பரஸ் (P)",
    kLabel: "பொட்டாசியம் (K)",
    unitsNote:
      "ஆய்வக அறிக்கையில் உள்ளவாறு இயல்பாக இலக்கணப்படுத்துங்கள். முடிவுகளில் N kg/ha ஆகவும் P, K ppm ஆகவும் AgriOS காட்டும்.",
    soilTestNote:
      "சமீபத்திய மண் சோதனையில் இருந்து மதிப்புகள் வர வேண்டும். N, P அல்லது K ஐ காலியாக விட்டால், வெளியிடப்பட்ட அடிப்படை மதிப்பு பயன்படுத்தப்படும் (குறிக்கப்படும்).",
    submit: "உரத் திட்டத்தை உருவாக்கு",
    submitting: "திட்டத்தை உருவாக்குகிறது…",

    resultEmpty: "திட்டம் இன்னும் இல்லை",
    resultEmptyHint: "மேலே உள்ள மண் மதிப்புகளை நிரப்பி உங்கள் முதல் உரத் திட்டத்தை உருவாக்குங்கள்.",
    nutrientStatus: "சத்து நிலை",
    nutrientStatusHint: "ஒவ்வொரு மதிப்பும் இந்தப் பயிரின் குறிப்பு வரம்புடன் எவ்வாறு ஒப்பிடப்படுகிறது.",
    guidance: "நிலைவாரியான வழிகாட்டுதல்",
    guidanceHint: "குறிப்புப் பரிந்துரைகள் — உங்கள் வயல் மற்றும் உள்ளூர் அறிவுரைக்கேற்ப மாற்றவும்.",
    source: "மூலம்",
    notes: "குறிப்புகள்",
    missingFields: "உங்கள் உள்ளீட்டில் இல்லாதவை",
    disclaimer:
      "வழிகாட்டுதல் குறிப்பு அடிப்படையிலானது, மருந்து அல்ல. வாங்குவதற்கு முன் அளவுகளை உள்ளூர் மண் சோதனை மற்றும் விவசாய விரிவாக்க அதிகாரியுடன் உறுதிப்படுத்தவும்.",

    savedTitle: "சேமிக்கப்பட்ட திட்டங்கள்",
    savedHint: "தேர்ந்தெடுத்த பண்ணைக்கான திட்டங்கள்.",
    savedEmpty: "சேமிக்கப்பட்ட திட்டங்கள் இல்லை",
    savedEmptyHint: "மேலே ஒரு திட்டத்தை உருவாக்குங்கள் — இங்கே பட்டியலிடப்படும்.",

    referenceTitle: "உள்ளடக்கப்பட்ட குறிப்பு அட்டவணை",
    referenceHint: "AgriOS பயன்படுத்திய வெளியிடப்பட்ட குறிப்புத் தரவு, அப்படியே காட்டப்படுகிறது.",
  },
};
