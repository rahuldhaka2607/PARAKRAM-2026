import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Languages } from 'lucide-react'
import type {
  CitizenFeedbackOutcome,
  NotificationCategory,
  PriorityBand,
  RecurrenceStatus,
  Role,
  Severity,
  WorkStatus,
} from '@roadwatch/contracts'

export type Language = 'en' | 'hi'

const STORAGE_KEY = 'roadwatch-lang'

const messages = {
  // Navigation & shell
  nav_workspace: { en: 'Workspace', hi: 'कार्यक्षेत्र' },
  nav_infrastructure: { en: 'Infrastructure', hi: 'बुनियादी ढांचा' },
  nav_management: { en: 'Management', hi: 'प्रबंधन' },
  nav_dashboard: { en: 'Dashboard', hi: 'डैशबोर्ड' },
  nav_live_map: { en: 'Live Road Map', hi: 'लाइव सड़क मानचित्र' },
  nav_report_damage: { en: 'Report Damage', hi: 'क्षति की रिपोर्ट करें' },
  nav_my_reports: { en: 'My Reports', hi: 'मेरी रिपोर्ट' },
  nav_assigned_complaints: { en: 'Assigned complaints', hi: 'सौंपी गई शिकायतें' },
  nav_inspections_queue: { en: 'Inspections', hi: 'निरीक्षण' },
  nav_all_complaints: { en: 'All complaints', hi: 'सभी शिकायतें' },
  nav_road_history: { en: 'Road History', hi: 'सड़क इतिहास' },
  nav_track_report: { en: 'Track Report', hi: 'रिपोर्ट ट्रैक करें' },
  nav_repair_verification: { en: 'Repair Verification', hi: 'मरम्मत सत्यापन' },
  nav_follow_up_inspections: { en: 'Follow-up Inspections', hi: 'अनुवर्ती निरीक्षण' },
  nav_accountability: { en: 'Accountability', hi: 'जवाबदेही डैशबोर्ड' },
  nav_notifications: { en: 'Notification Centre', hi: 'सूचना केंद्र' },
  nav_recurrence_analytics: { en: 'Recurrence Analytics', hi: 'पुनरावृत्ति विश्लेषण' },
  nav_contractor_analytics: { en: 'Contractor Analytics', hi: 'ठेकेदार विश्लेषण' },
  nav_demo_mode: { en: 'Guided Demo', hi: 'गाइडेड डेमो' },
  nav_admin: { en: 'Admin Panel', hi: 'प्रशासन पैनल' },
  nav_settings: { en: 'Profile & Settings', hi: 'प्रोफ़ाइल और सेटिंग्स' },
  back_home: { en: 'Back to home', hi: 'होम पर वापस जाएं' },
  search_pages: { en: 'Search pages…', hi: 'पृष्ठ और रिकॉर्ड खोजें…' },
  demo_banner: {
    en: 'Demonstration dataset · Synthetic records',
    hi: 'प्रदर्शन डेटासेट · काल्पनिक परीक्षण रिकॉर्ड',
  },
  api_unavailable_banner: {
    en: 'Road records are unavailable. Check the API and database connection.',
    hi: 'सड़क रिकॉर्ड उपलब्ध नहीं हैं। एपीआई और डेटाबेस कनेक्शन जांचें।',
  },
  notifications: { en: 'Notifications', hi: 'सूचनाएं' },
  no_notifications: { en: 'No notifications.', hi: 'कोई सूचना नहीं है।' },
  checking_updates: { en: 'Checking for updates…', hi: 'अपडेट जांचे जा रहे हैं…' },
  mark_all_read: { en: 'Mark all as read', hi: 'सभी को पढ़ा हुआ चिह्नित करें' },
  mark_read: { en: 'Mark as read', hi: 'पढ़ा हुआ चिह्नित करें' },
  open_notification_centre: { en: 'Open Notification Centre', hi: 'सूचना केंद्र खोलें' },
  profile_menu: { en: 'Profile menu', hi: 'प्रोफ़ाइल मेनू' },
  guest: { en: 'Guest', hi: 'अतिथि' },
  guest_access: { en: 'Guest access', hi: 'अतिथि पहुंच' },
  login: { en: 'Log in', hi: 'लॉग इन करें' },
  register: { en: 'Register', hi: 'पंजीकरण करें' },
  create_account: { en: 'Create account', hi: 'खाता बनाएं' },
  logout: { en: 'Log out', hi: 'लॉग आउट करें' },
  logging_out: { en: 'Logging out…', hi: 'लॉग आउट हो रहा है…' },
  light: { en: 'Light', hi: 'लाइट' },
  dark: { en: 'Dark', hi: 'डार्क' },
  loading: { en: 'Loading…', hi: 'लोड हो रहा है…' },
  retry: { en: 'Retry', hi: 'पुनः प्रयास करें' },
  load_failure_title: { en: 'Couldn’t load road records', hi: 'सड़क रिकॉर्ड लोड नहीं हो सके' },
  load_failure_desc: {
    en: 'Check your connection and try again.',
    hi: 'अपना कनेक्शन जांचें और पुनः प्रयास करें।',
  },
  access_restricted: { en: 'Access restricted', hi: 'पहुंच प्रतिबंधित' },
  access_restricted_desc: {
    en: 'Your account does not have permission to open this page.',
    hi: 'आपके खाते को यह पृष्ठ खोलने की अनुमति नहीं है।',
  },
  return_dashboard: { en: 'Return to dashboard', hi: 'डैशबोर्ड पर लौटें' },

  // Language & Settings
  language_heading: { en: 'Language / भाषा', hi: 'भाषा / Language' },
  language_desc: {
    en: 'Switch between English and Hindi across navigation, forms, alerts, and reports.',
    hi: 'नेविगेशन, फॉर्म, अलर्ट और रिपोर्ट के लिए अंग्रेज़ी और हिंदी के बीच बदलें।',
  },
  appearance: { en: 'Appearance', hi: 'दिखावट' },
  appearance_desc: {
    en: 'Your choice is saved on this browser.',
    hi: 'आपकी पसंद इस ब्राउज़र पर सहेजी जाती है।',
  },
  service_status: { en: 'Service status', hi: 'सेवा स्थिति' },
  refresh: { en: 'Refresh', hi: 'रीफ़्रेश करें' },
  checking: { en: 'Checking…', hi: 'जांच जारी…' },
  available: { en: 'Available', hi: 'उपलब्ध' },
  unavailable: { en: 'Unavailable', hi: 'अनुपलब्ध' },
  guest_profile: { en: 'Guest profile', hi: 'अतिथि प्रोफ़ाइल' },
  guest_profile_desc: {
    en: 'Log in to edit your personal details and track complaints.',
    hi: 'अपना विवरण संपादित करने और शिकायतें ट्रैक करने के लिए लॉग इन करें।',
  },
  view_signin: { en: 'View sign-in options', hi: 'लॉग इन विकल्प देखें' },

  // Home page
  home_tagline: { en: 'Every Repair Has a History.', hi: 'हर मरम्मत का एक इतिहास है।' },
  home_hero_sub: {
    en: 'Track road damage complaints, verified repairs, recurring failures, and municipal warranty accountability across Indian cities.',
    hi: 'भारतीय शहरों में सड़क क्षति शिकायतों, सत्यापित मरम्मत, बार-बार होने वाली क्षति और वारंटी जवाबदेही को ट्रैक करें।',
  },
  home_features: { en: 'Features', hi: 'विशेषताएं' },
  home_how_it_works: { en: 'How it works', hi: 'यह कैसे काम करता है' },

  // Auth page
  auth_welcome_back: { en: 'Welcome back', hi: 'वापसी पर स्वागत है' },
  auth_create_title: { en: 'Create your account', hi: 'अपना खाता बनाएं' },
  auth_login_desc: {
    en: 'Log in to track complaints and road repairs.',
    hi: 'शिकायतों और सड़क मरम्मत को ट्रैक करने के लिए लॉग इन करें।',
  },
  auth_register_desc: {
    en: 'Register as a citizen to report road damage and follow each repair.',
    hi: 'सड़क क्षति की रिपोर्ट करने और हर मरम्मत को ट्रैक करने के लिए नागरिक के रूप में पंजीकरण करें।',
  },
  full_name: { en: 'Full name', hi: 'पूरा नाम' },
  email_address: { en: 'Email address', hi: 'ईमेल पता' },
  password: { en: 'Password', hi: 'पासवर्ड' },
  confirm_password: { en: 'Confirm password', hi: 'पासवर्ड की पुष्टि करें' },
  please_wait: { en: 'Please wait…', hi: 'कृपया प्रतीक्षा करें…' },
  already_registered: { en: 'Already registered?', hi: 'पहले से पंजीकृत हैं?' },
  new_to_roadwatch: { en: 'New to RoadWatch AI?', hi: 'RoadWatch AI पर नए हैं?' },
  use_demo_email: { en: 'Use a demo email', hi: 'डेमो ईमेल चुनें' },

  // Dashboard & Filters
  dashboard_title: { en: 'Dashboard', hi: 'डैशबोर्ड' },
  export_csv: { en: 'Export CSV', hi: 'CSV डाउनलोड करें' },
  live_map: { en: 'Live Map', hi: 'लाइव मानचित्र' },
  report_damage: { en: 'Report Damage', hi: 'क्षति की रिपोर्ट करें' },
  total_reported_defects: { en: 'Total reported defects', hi: 'कुल दर्ज दोष' },
  open_complaints: { en: 'Open complaints', hi: 'सक्रिय शिकायतें' },
  awaiting_verification: { en: 'Repairs awaiting verification', hi: 'सत्यापन प्रतीक्षित मरम्मत' },
  verified_repairs: { en: 'Verified repairs', hi: 'सत्यापित मरम्मत' },
  confirmed_recurring_defects: { en: 'Confirmed recurring defects', hi: 'पुष्ट पुनरावृत्ति दोष' },
  median_observed_durability: { en: 'Median observed durability', hi: 'औसत दर्ज टिकाऊपन' },
  pending_inspections: { en: 'Pending inspections', hi: 'लंबित निरीक्षण' },
  search_placeholder: {
    en: 'Complaint ID, Road ID, road, city, landmark, contractor',
    hi: 'शिकायत आईडी, सड़क आईडी, सड़क, शहर, लैंडमार्क या ठेकेदार',
  },
  advanced_search: { en: 'Advanced search', hi: 'उन्नत खोज' },
  reset_filters: { en: 'Reset filters', hi: 'फ़िल्टर रीसेट करें' },
  all_cities: { en: 'All cities', hi: 'सभी शहर' },
  all_roads: { en: 'All roads', hi: 'सभी सड़कें' },
  all_categories: { en: 'All categories', hi: 'सभी श्रेणियाँ' },
  all_severities: { en: 'All severities', hi: 'सभी गंभीरता स्तर' },
  all_statuses: { en: 'All statuses', hi: 'सभी स्थितियाँ' },
  all_contractors: { en: 'All contractors', hi: 'सभी ठेकेदार' },
  all_repair_statuses: { en: 'All repair claim states', hi: 'सभी मरम्मत दावा स्थितियाँ' },
  open_unresolved: { en: 'Open / Unresolved complaints', hi: 'खुली / अनसुलझी शिकायतें' },
  from_date: { en: 'From date', hi: 'प्रारंभ दिनांक' },
  to_date: { en: 'To date', hi: 'अंतिम दिनांक' },
  complaint_id_label: { en: 'Complaint ID', hi: 'शिकायत आईडी' },
  road_id_label: { en: 'Road ID', hi: 'सड़क आईडी' },
  landmark_label: { en: 'Landmark', hi: 'लैंडमार्क' },
  contractor_label: { en: 'Contractor', hi: 'ठेकेदार' },
  repair_status_label: { en: 'Repair claim status', hi: 'मरम्मत दावा स्थिति' },

  // Report Form
  city: { en: 'City', hi: 'शहर' },
  road_name: { en: 'Road name', hi: 'सड़क का नाम' },
  landmark_direction: { en: 'Landmark or direction', hi: 'लैंडमार्क या दिशा' },
  road_direction: { en: 'Road direction (optional)', hi: 'सड़क की दिशा (वैकल्पिक)' },
  use_current_location: { en: 'Use current location', hi: 'वर्तमान स्थान उपयोग करें' },
  latitude: { en: 'Latitude', hi: 'अक्षांश (Latitude)' },
  longitude: { en: 'Longitude', hi: 'देशांतर (Longitude)' },
  gps_accuracy: { en: 'GPS accuracy (m)', hi: 'जीपीएस सटीकता (मीटर)' },
  damage_type: { en: 'Damage type', hi: 'क्षति का प्रकार' },
  severity: { en: 'Severity', hi: 'गंभीरता' },
  description: { en: 'Description', hi: 'विवरण' },
  damage_photo: { en: 'Photo of the damage', hi: 'क्षति का फ़ोटो' },
  submit_report: { en: 'Submit report', hi: 'रिपोर्ट जमा करें' },
  similar_nearby: {
    en: 'Similar road damage has already been reported nearby.',
    hi: 'पास में इसी तरह की सड़क क्षति की रिपोर्ट पहले से दर्ज है।',
  },
  support_existing: { en: 'Support Existing Report', hi: 'मौजूदा रिपोर्ट का समर्थन करें' },
  add_evidence: { en: 'Add Additional Evidence', hi: 'अतिरिक्त साक्ष्य जोड़ें' },
  report_different: { en: 'Report Different Damage', hi: 'अलग क्षति की रिपोर्ट करें' },

  // Case actions, PDF & Tracking
  download_case_pdf: { en: 'Download Inspection PDF', hi: 'निरीक्षण PDF डाउनलोड करें' },
  download_public_pdf: { en: 'Download Public PDF Report', hi: 'सार्वजनिक PDF रिपोर्ट डाउनलोड करें' },
  public_passport_btn: { en: 'Open public road passport', hi: 'सार्वजनिक रोड पासपोर्ट खोलें' },
  track_publicly: { en: 'Track publicly', hi: 'सार्वजनिक ट्रैकिंग देखें' },
  potential_warranty_review: {
    en: 'Potential warranty review required.',
    hi: 'संभावित वारंटी समीक्षा आवश्यक है।',
  },
  track_title: { en: 'Public Report Tracking', hi: 'सार्वजनिक रिपोर्ट ट्रैकिंग' },
  track_desc: {
    en: 'Check complaint progress, verified repairs, recurrence status, and public road passbook information without sign-in. Personal reporter details and private files are excluded.',
    hi: 'बिना लॉग-इन के शिकायत की स्थिति, सत्यापित मरम्मत, पुनरावृत्ति और सार्वजनिक रोड पासपोर्ट देखें। व्यक्तिगत पहचान और निजी फ़ाइलें छिपाई जाती हैं।',
  },
  track_search_btn: { en: 'Track Report', hi: 'रिपोर्ट खोजें' },
  track_placeholder: {
    en: 'Enter Complaint ID (RW-CASE-… / UUID), Road ID (RW-…), Road, or City',
    hi: 'शिकायत आईडी (RW-CASE-… / UUID), सड़क आईडी (RW-…), सड़क या शहर दर्ज करें',
  },
  notifications_title: { en: 'Notification Centre', hi: 'सूचना केंद्र' },
  notifications_desc: {
    en: 'Track complaint updates, contractor assignments, repair completions, inspection results, recurrence alerts, follow-up reminders, and warranty review notices.',
    hi: 'शिकायत अपडेट, ठेकेदार आवंटन, मरम्मत पूर्णता, निरीक्षण परिणाम, पुनरावृत्ति अलर्ट, अनुवर्ती अनुस्मारक और वारंटी समीक्षा सूचनाएं देखें।',
  },
  demo_title: { en: 'Guided Demonstration Mode', hi: 'गाइडेड डेमो मोड (परीक्षण)' },
  demo_desc: {
    en: 'Development-only interactive walkthrough of the complete 18-day recurrence and warranty accountability cycle using isolated fictional records.',
    hi: 'अलग काल्पनिक रिकॉर्ड के साथ 18-दिन की पुनरावृत्ति और वारंटी जवाबदेही कहानी का डेवलपमेंट-ओनली इंटरैक्टिव प्रदर्शन।',
  },
} as const

export type MsgKey = keyof typeof messages

const workLabelsHi: Record<WorkStatus, string> = {
  OPEN: 'खुली',
  ASSIGNED: 'ठेकेदार नियुक्त',
  IN_PROGRESS: 'मरम्मत जारी',
  AWAITING_REVIEW: 'सत्यापन प्रतीक्षित',
  REWORK: 'पुनः कार्य आवश्यक',
  REPAIRED: 'मरम्मत पूर्ण',
}

const workLabelsEn: Record<WorkStatus, string> = {
  OPEN: 'Open',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'Repair started',
  AWAITING_REVIEW: 'Awaiting review',
  REWORK: 'Rework needed',
  REPAIRED: 'Repaired',
}

const repairClaimLabelsHi: Record<'SUBMITTED' | 'APPROVED' | 'REJECTED', string> = {
  SUBMITTED: 'जमा किया गया',
  APPROVED: 'स्वीकृत',
  REJECTED: 'अस्वीकृत',
}

const severityHi: Record<Severity, string> = {
  LOW: 'कम',
  MEDIUM: 'मध्यम',
  HIGH: 'उच्च',
  CRITICAL: 'गंभीर',
}

const severityEn: Record<Severity, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
}

const categoriesHi: Record<string, string> = {
  Pothole: 'गड्ढा (Pothole)',
  'Surface cracking': 'सतह में दरारें',
  Waterlogging: 'जलभराव',
  'Broken edge': 'टूटा हुआ किनारा',
  Other: 'अन्य',
}

const recurrenceStatusHi: Record<RecurrenceStatus, string> = {
  NONE: 'सामान्य अवलोकन',
  PENDING_REVIEW: 'संभावित पुनरावृत्ति · समीक्षा लंबित',
  CONFIRMED: 'पुष्ट पुनरावृत्ति',
  UNRELATED: 'असंबंधित निकटवर्ती क्षति',
  REJECTED: 'अस्वीकृत अवलोकन',
}

const recurrenceStatusEn: Record<RecurrenceStatus, string> = {
  NONE: 'Standard observation',
  PENDING_REVIEW: 'Possible recurrence · Pending inspection',
  CONFIRMED: 'Confirmed recurrence',
  UNRELATED: 'Unrelated nearby damage',
  REJECTED: 'Rejected observation',
}

const rolesHi: Record<Role, string> = {
  CONTRACTOR: 'ठेकेदार',
  CITIZEN: 'नागरिक',
  MUNICIPAL_OFFICER: 'नगर निगम अधिकारी',
  INSPECTOR: 'निरीक्षक',
  ADMINISTRATOR: 'प्रशासक',
}

const rolesEn: Record<Role, string> = {
  CONTRACTOR: 'Contractor',
  CITIZEN: 'Citizen',
  MUNICIPAL_OFFICER: 'Municipal Officer',
  INSPECTOR: 'Inspector',
  ADMINISTRATOR: 'Administrator',
}

const citizenOutcomeHi: Record<CitizenFeedbackOutcome, string> = {
  VISIBLE_IMPROVEMENT: 'सुधार दिखाई दे रहा है',
  DAMAGE_REMAINS: 'क्षति अभी भी बनी हुई है',
  DAMAGE_RETURNED: 'क्षति फिर से लौट आई है',
}

const citizenOutcomeEn: Record<CitizenFeedbackOutcome, string> = {
  VISIBLE_IMPROVEMENT: 'Visible improvement',
  DAMAGE_REMAINS: 'Damage remains',
  DAMAGE_RETURNED: 'Damage returned',
}

const priorityBandHi: Record<PriorityBand, string> = {
  VERY_EARLY: 'अति शीघ्र पुनरावृत्ति (0–30 दिन)',
  EARLY: 'शीघ्र पुनरावृत्ति (31–90 दिन)',
  MODERATE: 'मध्यम पुनरावृत्ति (91–180 दिन)',
  LONG_TERM: 'दीर्घकालिक पुनरावृत्ति (>180 दिन)',
  BASELINE: 'आधारभूत निरीक्षण',
}

const notificationCatLabels: Record<NotificationCategory, { en: string; hi: string }> = {
  COMPLAINT_UPDATE: { en: 'Complaint update', hi: 'शिकायत अपडेट' },
  ASSIGNMENT_CHANGE: { en: 'Assignment change', hi: 'आवंटन परिवर्तन' },
  REPAIR_COMPLETION: { en: 'Repair & review', hi: 'मरम्मत और समीक्षा' },
  INSPECTION_RESULT: { en: 'Inspection result', hi: 'निरीक्षण परिणाम' },
  RECURRENCE_ALERT: { en: 'Recurrence alert', hi: 'पुनरावृत्ति अलर्ट' },
  FOLLOW_UP_REMINDER: { en: 'Follow-up reminder', hi: 'अनुवर्ती अनुस्मारक' },
  WARRANTY_REVIEW: { en: 'Warranty review', hi: 'वारंटी समीक्षा' },
  SYSTEM: { en: 'System notice', hi: 'सिस्टम सूचना' },
}

const healthBandHi: Record<string, string> = {
  Good: 'अच्छा (Good)',
  Satisfactory: 'संतोषजनक (Satisfactory)',
  'Needs Attention': 'ध्यान देने योग्य (Needs Attention)',
  Poor: 'खराब (Poor)',
  Critical: 'गंभीर (Critical)',
  'Unavailable (Insufficient data)': 'अनुपलब्ध (अपर्याप्त डेटा)',
}

const exactErrorTranslations: Record<string, string> = {
  'Passwords do not match.': 'पासवर्ड मेल नहीं खाते।',
  'Use 10 or more characters and up to 72 bytes.': 'कम से कम 10 अक्षर और अधिकतम 72 बाइट्स का उपयोग करें।',
  'Use at least 10 characters.': 'कम से कम 10 अक्षर दर्ज करें।',
  'That domain is reserved for demonstrations.': 'यह डोमेन केवल प्रदर्शन के लिए आरक्षित है।',
  'Incorrect email or password, or account unavailable.': 'गलत ईमेल या पासवर्ड, या खाता उपलब्ध नहीं है।',
  'This email is already registered. Try logging in.': 'यह ईमेल पहले से पंजीकृत है। कृपया लॉग इन करें।',
  'Can’t reach RoadWatch. Check your connection and retry.': 'RoadWatch सर्वर से संपर्क नहीं हो पा रहा है। कनेक्शन जांचें।',
  'RoadWatch is temporarily unavailable.': 'RoadWatch अस्थायी रूप से अनुपलब्ध है।',
  'Select a future date and time in IST.': 'IST में भविष्य की तिथि और समय चुनें।',
  'Choose one JPG, PNG or WebP photo up to 5 MB.': '5 MB तक की एक JPG, PNG या WebP फ़ोटो चुनें।',
  'Complaint not found.': 'शिकायत रिकॉर्ड नहीं मिला।',
  'You have already supported this report.': 'आप पहले ही इस रिपोर्ट का समर्थन कर चुके हैं।',
  'This observation has already been reviewed.': 'इस अवलोकन की समीक्षा पहले ही हो चुकी है।',
  'Only active complaints can be supported.': 'केवल सक्रिय शिकायतों का समर्थन किया जा सकता है।',
  'Choose the original report when marking a duplicate.': 'डुप्लिकेट चिह्नित करने के लिए मूल रिपोर्ट चुनें।',
  'Your role cannot perform this action.': 'आपकी भूमिका को यह क्रिया करने की अनुमति नहीं है।',
  'Notification not found.': 'सूचना नहीं मिली।',
  'Demonstration workflow is only enabled in development demo mode.': 'प्रदर्शन वर्कफ़्लो केवल डेवलपमेंट डेमो मोड में सक्रिय है।',
}

export function translateErrorMessage(raw: string | undefined | null, lang: Language): string {
  if (!raw) return ''
  if (lang === 'en') return raw
  if (exactErrorTranslations[raw]) return exactErrorTranslations[raw]
  if (raw.includes('Invalid email')) return 'कृपया मान्य ईमेल पता दर्ज करें।'
  if (raw.includes('too small') || raw.includes('Too small')) return 'दर्ज मान न्यूनतम लंबाई से कम है।'
  return raw
}

export function translateNotificationMessage(raw: string, lang: Language): string {
  if (lang === 'en') return raw
  if (raw.startsWith('Welcome to the NCR demonstration')) {
    return 'एनसीआर प्रदर्शन में आपका स्वागत है। सभी नमूना मामले काल्पनिक हैं।'
  }
  if (raw.startsWith('New complaint on ')) {
    return raw.replace('New complaint on ', 'नई शिकायत दर्ज: ')
  }
  if (raw.startsWith('Additional evidence added on ')) {
    return raw.replace('Additional evidence added on ', 'अतिरिक्त साक्ष्य जोड़ा गया: ')
  }
  if (raw.startsWith('Contractor assigned on ')) {
    return raw.replace('Contractor assigned on ', 'ठेकेदार नियुक्त: ')
  }
  if (raw.startsWith('Repair awaiting review on ')) {
    return raw.replace('Repair awaiting review on ', 'मरम्मत समीक्षा प्रतीक्षित: ')
  }
  if (raw.startsWith('Recurring damage confirmed on ')) {
    return raw.replace('Recurring damage confirmed on ', 'पुनरावृत्ति क्षति की पुष्टि: ')
  }
  if (raw.startsWith('Potential warranty review required on ')) {
    return raw.replace('Potential warranty review required on ', 'संभावित वारंटी समीक्षा आवश्यक: ')
  }
  if (raw.startsWith('Citizen supported complaint on ')) {
    return raw.replace('Citizen supported complaint on ', 'नागरिक ने शिकायत का समर्थन किया: ')
  }
  if (raw.includes('scheduled on ')) {
    return raw.replace('scheduled on ', 'निरीक्षण निर्धारित: ')
  }
  if (raw.startsWith('Inspection recorded on ')) {
    return raw.replace('Inspection recorded on ', 'निरीक्षण निष्कर्ष दर्ज: ')
  }
  if (raw.startsWith('Demo Story:')) {
    return raw.replace('Demo Story:', 'डेमो कहानी:')
  }
  return raw
}

// Only translate interface terms and generated event labels, never user narratives.
const roadLabelsHi: Record<string, string> = {
  'Critical severity': 'अत्यंत गंभीर',
  'High severity': 'उच्च गंभीरता',
  'Medium severity': 'मध्यम गंभीरता',
  'Low severity': 'कम गंभीरता',
  'Confirmed recurrence hotspot': 'पुष्ट पुनरावृत्ति का स्थान',
  'Possible recurrence pending review': 'संभावित पुनरावृत्ति की समीक्षा लंबित',
  'No confirmed recurrence': 'कोई पुष्ट पुनरावृत्ति नहीं',
  'Very Early (0–30 days)': 'बहुत जल्दी (0–30 दिन)',
  'Early (31–90 days)': 'जल्दी (31–90 दिन)',
  'Moderate (91–180 days)': 'मध्यम (91–180 दिन)',
  'Long-Term (>180 days)': 'दीर्घ अवधि (180 दिन से अधिक)',
  'Baseline observation': 'प्रारंभिक अवलोकन',
  'No pending inspection': 'कोई निरीक्षण लंबित नहीं',
  'Good (85–100)': 'अच्छी (85–100)',
  'Satisfactory (70–84)': 'संतोषजनक (70–84)',
  'Needs Attention (50–69)': 'ध्यान आवश्यक (50–69)',
  'Poor (30–49)': 'खराब (30–49)',
  'Critical (0–29)': 'गंभीर (0–29)',
  'Insufficient data': 'अपर्याप्त डेटा',
  'Open / active complaint': 'सक्रिय शिकायत',
  'Active + confirmed recurrence': 'सक्रिय और पुष्ट पुनरावृत्ति',
  'Total complaints':'कुल शिकायतें','Unique defects':'अलग क्षतियाँ','Verified repairs':'सत्यापित मरम्मत',
  'Confirmed recurrences':'पुष्ट पुनरावृत्तियाँ','Observed durability':'दर्ज अवधि',
  'Demo seed':'डेमो डेटा','Current condition':'मौजूदा स्थिति','Approved repairs':'स्वीकृत मरम्मत',
  'Confirmed recurring damage':'पुनः क्षति की पुष्टि','Complaints':'शिकायतें','Reports':'रिपोर्ट',
  'Original damage':'मूल क्षति','Repair completion':'मरम्मत पूर्ण','Verification':'सत्यापन',
  'New damage':'नई क्षति','Confirmed recurrence':'पुष्ट पुनरावृत्ति',
  'All events':'सभी घटनाएँ','Repairs':'मरम्मत','Inspections & Recurrence':'निरीक्षण और पुनरावृत्ति',
  'Roads':'सड़कें','Repairs submitted':'दर्ज मरम्मत','Total unique defects':'कुल अलग क्षतियाँ',
  'Unresolved defects':'अनसुलझी क्षतियाँ','Recorded expenditure (₹)':'दर्ज खर्च (₹)',
  'Citizen':'नागरिक','Municipal Officer':'नगर अधिकारी','Inspector':'निरीक्षक','Administrator':'प्रशासक',
  'Reviewed':'समीक्षित','Assigned':'आवंटित','Supported':'समर्थित','Confirmed':'पुष्ट','Pending':'लंबित',
  'CONFIRMED':'पुष्ट','PENDING':'लंबित','REJECTED':'अस्वीकृत','Duplicate':'दोहराव',
  'Approved':'स्वीकृत','Rejected':'अस्वीकृत','Awaiting review':'समीक्षा लंबित','Pending review':'समीक्षा लंबित',
  'Rework needed':'फिर से काम आवश्यक','In progress':'कार्य जारी','Inspected':'निरीक्षण पूर्ण','Unrelated':'असंबंधित',
  'Initial road damage complaint':'सड़क क्षति की पहली शिकायत','Initial complaint rejected':'प्रारंभिक शिकायत अस्वीकृत',
  'Municipal officer review recorded':'नगर अधिकारी की समीक्षा दर्ज','Complaint assigned to municipal officer':'नगर अधिकारी को शिकायत सौंपी गई',
  'Contractor assigned for repair work':'मरम्मत के लिए ठेकेदार नियुक्त','Road repair work started':'मरम्मत शुरू हुई',
  'Site inspection findings recorded':'स्थल निरीक्षण के निष्कर्ष दर्ज','Inspector approved repair completion claim':'निरीक्षक ने मरम्मत को स्वीकृति दी',
  'Inspector rejected claim and requested rework':'निरीक्षक ने पुनः मरम्मत की माँग की',
  'Additional citizen evidence attached':'नागरिक का अतिरिक्त प्रमाण संलग्न','Citizen supported existing report':'नागरिक ने शिकायत का समर्थन किया',
  'Repair awaiting inspection review':'मरम्मत की समीक्षा लंबित','Possible recurring damage under review':'संभावित पुनरावृत्ति की समीक्षा जारी',
  'Reported damage awaiting review':'क्षति की समीक्षा लंबित','HIGH':'उच्च','MEDIUM':'मध्यम','LOW':'कम','CRITICAL':'गंभीर',
  'Repaired · Under observation': 'मरम्मत पूरी · निगरानी में', 'Rework required':'दोबारा कार्य आवश्यक',
  'Repair assigned':'मरम्मत आवंटित','Repair in progress':'मरम्मत जारी','Confirmed unresolved damage':'पुष्ट क्षति का समाधान लंबित',
  'MODERATE':'मध्यम',
  'No complaints recorded':'कोई शिकायत दर्ज नहीं है',
  'Unresolved defect severity':'अनसुलझी क्षति की गंभीरता','Confirmed recurrence history':'पुनरावृत्ति का इतिहास',
  'Outstanding repair delays':'मरम्मत में देरी','Active defect density':'सक्रिय क्षति घनत्व','Verified inspection findings':'सत्यापित निरीक्षण परिणाम',
  'Defect severity':'क्षति की गंभीरता','Recent repair proximity':'हाल की मरम्मत','Pending recurrence observations':'लंबित पुनरावृत्ति',
  'Outstanding age & overdue inspections':'लंबित समय और निरीक्षण','Independent supporting reports':'स्वतंत्र समर्थन',
  'Early recurrence alerts':'शीघ्र पुनरावृत्ति अलर्ट', 'Warranty review cases':'वारंटी समीक्षा के मामले',
  'Overdue inspections':'विलंबित निरीक्षण','Repeatedly repaired sites':'बार-बार मरम्मत वाले स्थल',
  'Unverified repair claims':'असत्यापित मरम्मत दावे','No prior confirmed recurrences.':'पहले कोई पुनरावृत्ति पुष्ट नहीं हुई।',
  'No pending recurrence reviews.':'पुनरावृत्ति की समीक्षा लंबित नहीं है।',
  'No unresolved defects currently active.':'कोई सक्रिय क्षति नहीं है।',
  'No post-repair failure window triggered.':'मरम्मत के बाद क्षति का संकेत नहीं है।',
  'No aging complaint backlog.':'लंबे समय से कोई शिकायत लंबित नहीं है।',
  'Single-source or baseline reporting only.':'कोई स्वतंत्र समर्थन दर्ज नहीं है।',
  'No unresolved defects remaining on this road segment.':'इस सड़क पर कोई अनसुलझी क्षति नहीं है।',
  'No completed repair cycles yet (weight redistributed).':'अभी कोई मरम्मत चक्र पूरा नहीं हुआ। भार दूसरे कारकों में बँटा है।',
  'No unresolved backlog or overdue inspections.':'कोई बकाया शिकायत या विलंबित निरीक्षण नहीं है।',
  'No completed field inspections or repair verifications yet (weight redistributed).':'निरीक्षण या सत्यापन अभी पूरा नहीं हुआ। भार दूसरे कारकों में बँटा है।',
  'ADEQUATE':'पर्याप्त','LIMITED':'सीमित','INSUFFICIENT':'अपर्याप्त',
}
function translateRoadLabel(text: string) {
  if (Object.hasOwn(roadLabelsHi, text)) return roadLabelsHi[text]
  // These are the fixed factor explanations produced by health-risk.ts.
  // Retain the server's counts, severity and time intervals.
  const severity = (level:string) => roadLabelsHi[level] ?? level
  return text
    .replace(/^(\d+) unresolved defect\(s\); highest severity is (\w+)\.$/, (_, count, level) => count+' अनसुलझी क्षतियाँ · अधिकतम गंभीरता '+severity(level))
    .replace(/^Highest active severity is (\w+) \((\d+) open defect\(s\)\)\.$/, (_,level,count) => count+' सक्रिय क्षतियाँ · अधिकतम गंभीरता '+severity(level))
    .replace(/^(\d+) confirmed recurrence.*?, (\d+) pending observation.*? across (\d+) approved repair.*$/, '$3 स्वीकृत मरम्मत · $1 पुष्ट पुनरावृत्तियाँ · $2 लंबित अवलोकन')
    .replace(/^(\d+) unique unresolved defect.*? \((\d+) duplicate report.*$/, '$1 अलग अनसुलझी क्षतियाँ · $2 डुप्लिकेट रिपोर्ट हटाई गईं')
    .replace(/^(\d+) completed inspection.*?, (\d+) approval verification.*?, (\d+) rejection.*$/, '$1 निरीक्षण पूरे · $2 स्वीकृतियाँ · $3 अस्वीकृतियाँ')
    .replace(/^Oldest (?:unresolved|open) complaint is (\d+) day\(s\) old/, 'सबसे पुरानी लंबित शिकायत $1 दिन पुरानी है')
    .replace(/(?: with |; )(\d+) (?:overdue inspection\(s\)|inspection\(s\) overdue)/,' · $1 विलंबित निरीक्षण')
    .replace(/^All defects resolved, but (\d+) scheduled inspection.*$/, 'सभी क्षतियाँ ठीक हो गईं · $1 निरीक्षण विलंबित हैं।')
    .replace(/^(\d+) inspection\(s\) past scheduled date\.$/, '$1 निरीक्षण विलंबित हैं।')
    .replace(/^Pending observation reported (\d+) day.*$/, 'मरम्मत के $1 दिन बाद अवलोकन दर्ज हुआ। समीक्षा लंबित है।')
    .replace(/^Recent approved repair completed (\d+) day.*$/, 'स्वीकृत मरम्मत $1 दिन पहले पूरी हुई। प्रारंभिक निगरानी जारी है।')
    .replace(/^Latest approved repair completed (\d+) day.*$/, 'अंतिम स्वीकृत मरम्मत $1 दिन पहले हुई। कोई नया अवलोकन नहीं है।')
    .replace(/^(\d+) unreviewed post-repair observation.*$/, 'मरम्मत के बाद $1 अवलोकन निरीक्षण के लिए लंबित हैं।')
    .replace(/^(\d+) confirmed recurrence cycle.*$/, 'इस सड़क पर $1 चक्रों में पुनरावृत्ति पुष्ट हुई।')
    .replace(/^(\d+) independent supporting endorsement.*$/, '$1 स्वतंत्र समर्थन या अलग रिपोर्ट दर्ज हैं।')
    .replace('Repair completion evidence submitted','मरम्मत का प्रमाण दर्ज')
    .replace('Subsequent repair completed','अगली मरम्मत पूरी')
    .replace('Inspector confirmed recurring damage','निरीक्षक ने पुनरावृत्ति की पुष्टि की')
    .replace('Possible recurrence observed','संभावित पुनरावृत्ति दर्ज')
    .replace('Repair execution started','मरम्मत शुरू हुई')
    .replace('days after Cycle','दिन बाद, चक्र').replace('Cycle #','चक्र #').replace(' repair)',' की मरम्मत)')
}

type I18nCtx = {
  roadLabel: (text: string) => string
  lang: Language
  setLang: (next: Language) => void
  toggleLang: () => void
  t: (key: MsgKey) => string
  statusLabel: (s: WorkStatus) => string
  repairClaimLabel: (s: 'SUBMITTED' | 'APPROVED' | 'REJECTED') => string
  severityLabel: (s: Severity) => string
  categoryLabel: (c: string) => string
  recurrenceLabel: (r: RecurrenceStatus) => string
  roleLabel: (r: Role) => string
  citizenOutcomeLabel: (o: CitizenFeedbackOutcome) => string
  priorityBandLabel: (b: PriorityBand) => string
  healthBandLabel: (label: string) => string
  notificationCatLabel: (c: NotificationCategory) => string
  workTitleLabel: (role?: Role) => string
  errorLabel: (err: Error | null | string | undefined) => string
  notificationLabel: (message: string) => string
}

const Context = createContext<I18nCtx | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'hi' ? 'hi' : 'en'
    } catch {
      return 'en'
    }
  })

  useEffect(() => {
    document.documentElement.lang = lang
    try {
      localStorage.setItem(STORAGE_KEY, lang)
    } catch {
      // ignore storage errors
    }
  }, [lang])

  const value: I18nCtx = {
    lang,
    setLang: (next) => setLangState(next),
    toggleLang: () => setLangState((prev) => (prev === 'en' ? 'hi' : 'en')),
    t: (key) => messages[key][lang],
    roadLabel: (text) => (lang === 'hi' ? translateRoadLabel(text) : text),
    statusLabel: (s) => (lang === 'hi' ? workLabelsHi[s] : workLabelsEn[s]),
    repairClaimLabel: (s) => (lang === 'hi' ? repairClaimLabelsHi[s] : s.toLowerCase()),
    severityLabel: (s) => (lang === 'hi' ? severityHi[s] : severityEn[s]),
    categoryLabel: (c) => (lang === 'hi' ? (categoriesHi[c] ?? c) : c),
    recurrenceLabel: (r) => (lang === 'hi' ? recurrenceStatusHi[r] : recurrenceStatusEn[r]),
    roleLabel: (r) => (lang === 'hi' ? rolesHi[r] : rolesEn[r]),
    citizenOutcomeLabel: (o) => (lang === 'hi' ? citizenOutcomeHi[o] : citizenOutcomeEn[o]),
    priorityBandLabel: (b) =>
      lang === 'hi'
        ? priorityBandHi[b]
        : b === 'VERY_EARLY'
          ? 'Very Early Recurrence'
          : b === 'EARLY'
            ? 'Early Recurrence'
            : b === 'MODERATE'
              ? 'Moderate Recurrence'
              : b === 'LONG_TERM'
                ? 'Long-Term Recurrence'
                : 'Baseline',
    healthBandLabel: (lbl) => (lang === 'hi' ? (healthBandHi[lbl] ?? lbl) : lbl),
    notificationCatLabel: (c) => notificationCatLabels[c][lang],
    workTitleLabel: (role) => {
      if (role === 'ADMINISTRATOR') return messages.nav_all_complaints[lang]
      if (role === 'MUNICIPAL_OFFICER' || role === 'CONTRACTOR') return messages.nav_assigned_complaints[lang]
      if (role === 'INSPECTOR') return messages.nav_inspections_queue[lang]
      return messages.nav_my_reports[lang]
    },
    errorLabel: (err) => {
      const msg = typeof err === 'string' ? err : err?.message
      return translateErrorMessage(msg, lang)
    },
    notificationLabel: (message) => translateNotificationMessage(message, lang),
  }

  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useI18n(): I18nCtx {
  const ctx = useContext(Context)
  if (!ctx) throw new Error('useI18n must be used inside LanguageProvider')
  return ctx
}

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { lang, toggleLang } = useI18n()
  return (
    <button
      type="button"
      onClick={toggleLang}
      aria-label={lang === 'en' ? 'Switch language to Hindi' : 'भाषा अंग्रेज़ी में बदलें'}
      data-testid="language-switcher"
      className={
        'inline-flex items-center justify-center rounded-lg border border-line bg-card text-xs font-semibold text-ink hover:bg-soft transition shrink-0 ' +
        (compact ? 'gap-1 px-1.5 h-8 sm:px-2 sm:h-9' : 'gap-1.5 px-2.5 h-9')
      }
    >
      <Languages size={14} className={compact ? 'hidden sm:block text-link shrink-0' : 'text-link shrink-0'} />
      <span>{compact ? (lang === 'en' ? 'हिन्दी' : 'EN') : lang === 'en' ? 'EN · हिन्दी' : 'हिन्दी · EN'}</span>
    </button>
  )
}
