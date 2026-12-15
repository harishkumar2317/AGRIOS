import type { LocalisedDict } from "@/lib/use-labels";

/** Module-scoped bilingual strings for the smart irrigation page. */
export interface IrrigationLabels {
  title: string;
  subtitle: string;

  formTitle: string;
  formHint: string;
  cropLabel: string;
  cropPlaceholder: string;
  sourceLabel: string;
  sourceSensor: string;
  sourceManual: string;
  sourceEstimated: string;
  helpSensor: string;
  helpManual: string;
  helpEstimated: string;
  moistureSensor: string;
  moistureManual: string;
  moistureEstimated: string;
  moisturePlaceholder: string;
  run: string;
  running: string;

  resultEmpty: string;
  resultEmptyHint: string;
  reason: string;
  suggestedTime: string;
  water: string;
  waterEstimated: string;
  rainProbability: string;
  rainfall: string;
  weather: string;
  factors: string;
  factorsHint: string;
  confirmRequired: string;

  historyTitle: string;
  historyHint: string;
  historyEmpty: string;
  historyEmptyHint: string;
  markCompleted: string;
  markSkipped: string;
}

export const irrigationLabels: LocalisedDict<IrrigationLabels> = {
  en: {
    title: "Smart Irrigation",
    subtitle:
      "Get a recommendation from soil moisture, crop stage and the live forecast — with the reasoning shown in full.",
    formTitle: "New recommendation",
    formHint: "One recommendation is logged every time you submit, so you can track it later.",
    cropLabel: "Crop",
    cropPlaceholder: "Select a crop",
    sourceLabel: "Where the moisture value comes from",
    sourceSensor: "sensor",
    sourceManual: "manual",
    sourceEstimated: "estimated",
    helpSensor:
      "sensor — a soil probe reading sent by a device on the farm. Treated as a live measurement.",
    helpManual: "manual — a value you measured yourself (hand probe or feel test) and typed in.",
    helpEstimated:
      "estimated — no measurement available. AgriOS derives a value from soil type and weather; it is never a measurement.",
    moistureSensor: "Soil moisture — sensor reading (%)",
    moistureManual: "Soil moisture — measured by you (%)",
    moistureEstimated: "Soil moisture — estimated by AgriOS, not measured (%)",
    moisturePlaceholder: "e.g. 34",
    run: "Get recommendation",
    running: "Checking weather and soil…",

    resultEmpty: "No recommendation yet",
    resultEmptyHint: "Choose a crop above and submit to see the recommendation here.",
    reason: "Why",
    suggestedTime: "Suggested time",
    water: "Water requirement",
    waterEstimated: "Estimated requirement — not a measured flow rate",
    rainProbability: "Rain probability (next 24 h)",
    rainfall: "Recent rainfall",
    weather: "Weather",
    factors: "What the recommendation is based on",
    factorsHint: "Every input the rules engine used, with its effect on the outcome.",
    confirmRequired: "Requires human confirmation — AgriOS does not control valves or pumps automatically.",

    historyTitle: "Irrigation history",
    historyHint: "Recommendations logged for the selected farm.",
    historyEmpty: "No irrigation records yet",
    historyEmptyHint: "Submit a recommendation and it will be logged here.",
    markCompleted: "Mark completed",
    markSkipped: "Mark skipped",
  },
  ta: {
    title: "புத்திசாலி நீர்ப்பாசனம்",
    subtitle:
      "மண் ஈரப்பதம், பயிர் நிலை மற்றும் நேரடி வானிலை முன்னறிவிப்பின் அடிப்படையில் பரிந்துரை — காரணங்கள் முழுமையாகக் காட்டப்படும்.",
    formTitle: "புதிய பரிந்துரை",
    formHint: "ஒவ்வொரு முறையும் சமர்ப்பிக்கும்போது ஒரு பரிந்துரைப் பதிவாகும் — பின்னர் கண்காணிக்கலாம்.",
    cropLabel: "பயிர்",
    cropPlaceholder: "பயிரைத் தேர்ந்தெடுக்கவும்",
    sourceLabel: "ஈரப்பத மதிப்பு எங்கிருந்து வருகிறது",
    sourceSensor: "சென்சர்",
    sourceManual: "கைமுறை",
    sourceEstimated: "மதிப்பீடு",
    helpSensor: "சென்சர் — பண்ணையில் உள்ள சாதனம் அனுப்பும் மண் சோதனை படிச்சிகை. நேரடி அளவீடாகக் கருதப்படும்.",
    helpManual: "நீங்களே அளந்த (கை சோதனை அல்லது உணர்வு சோதனை) மதிப்பை இங்கே உள்ளிடுவது.",
    helpEstimated:
      "மதிப்பீடு — அளவீடு இல்லை. மண் வகை மற்றும் வானிலையில் இருந்து AgriOS மதிப்பிடும்; அது அளவீடு அல்ல.",
    moistureSensor: "மண் ஈரப்பதம் — சென்சர் படிச்சிகை (%)",
    moistureManual: "மண் ஈரப்பதம் — நீங்கள் அளந்தது (%)",
    moistureEstimated: "மண் ஈரப்பதம் — AgriOS மதிப்பிட்டது, அளவீடு அல்ல (%)",
    moisturePlaceholder: "எ.கா. 34",
    run: "பரிந்துரையைப் பெறு",
    running: "வானிலை மற்றும் மண்ணைச் சரிபார்க்கிறது…",

    resultEmpty: "பரிந்துரை இன்னும் இல்லை",
    resultEmptyHint: "மேலே பயிரைத் தேர்ந்தெடுத்து சமர்ப்பியுங்கள் — பரிந்துரை இங்கே தோன்றும்.",
    reason: "காரணம்",
    suggestedTime: "பரிந்துரை நேரம்",
    water: "நீர் தேவை",
    waterEstimated: "மதிப்பிடப்பட்ட தேவை — அளக்கப்பட்ட பாய்வு விகிதம் அல்ல",
    rainProbability: "மழை வாய்ப்பு (அடுத்த 24 மணி)",
    rainfall: "சமீபத்திய மழை",
    weather: "வானிலை",
    factors: "பரிந்துரை எதை அடிப்படையாகக் கொண்டது",
    factorsHint: "விதிக் கணினி பயன்படுத்திய ஒவ்வொரு உள்ளீடும், அதன் விளைவுடன்.",
    confirmRequired:
      "மனித உறுதிப்பாடு தேவை — AgriOS குழாய்களையோ பம்புகளையோ தானாக இயக்குவதில்லை.",

    historyTitle: "நீர்ப்பாசன வரலாறு",
    historyHint: "தேர்ந்தெடுத்த பண்ணைக்கான பரிந்துரைப் பதிவுகள்.",
    historyEmpty: "நீர்ப்பாசனப் பதிவுகள் இல்லை",
    historyEmptyHint: "ஒரு பரிந்துரையைச் சமர்ப்பியுங்கள் — இங்கே பதிவாகும்.",
    markCompleted: "முடிந்ததாகக் குறி",
    markSkipped: "தவிர்த்ததாகக் குறி",
  },
};
