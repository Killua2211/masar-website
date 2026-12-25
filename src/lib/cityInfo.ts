// Information that is shown but not used for routing. Each block says where it comes from and when it was checked.
// Change it here when the operators change it.

export const CHECKED = "2026-12-26";

// Cairo Ring Road BRT, stations in service from the Alexandria Agricultural Road to Sun Capital, in order.
// Source (updated 10 Dec 2026): propertyfinder.eg/blog/الاتوبيس-الترددي. Zahraa El Maadi, the Autostrad and
// El Mansoureya are announced but not yet open, so they are left out. No coordinates: not in the planner.
export const BRT_SOURCE = "https://www.propertyfinder.eg/blog/%D8%A7%D9%84%D8%A7%D8%AA%D9%88%D8%A8%D9%8A%D8%B3-%D8%A7%D9%84%D8%AA%D8%B1%D8%AF%D8%AF%D9%8A/";
export const BRT_STATIONS: [en: string, ar: string][] = [
  ["Alexandria Agricultural Road", "الإسكندرية الزراعي"], ["Colonel Ahmed Abdel Rahim", "العقيد أحمد عبد الرحيم"],
  ["Shubra - Benha", "شبرا - بنها"], ["Bahtim", "بهتيم"], ["Mostorod", "مسطرد"], ["El Khusus", "الخصوص"], ["El Marg", "المرج"],
  ["El Qalag", "القلج"], ["Zakat Foundation", "مؤسسة الزكاة"], ["Ibrahim Orabi", "الفريق إبراهيم عرابي"], ["El Salam", "السلام"],
  ["Adly Mansour", "عدلي منصور"], ["Suez Road", "طريق السويس"], ["Police Academy", "أكاديمية الشرطة"],
  ["Field Marshal Tantawi", "المشير طنطاوي"], ["Golf", "الجولف"], ["Ain Sokhna Road", "طريق العين السخنة"], ["Maadi", "المعادي"],
  ["Mokattam", "المقطم"], ["El Gazaer", "الجزائر"], ["El Emamain", "الإمامين"], ["El Zahraa", "الزهراء"],
  ["El Bahr El Aazam", "البحر الأعظم"], ["El Omraneya", "العمرانية"], ["El Talbia", "الطالبية"], ["El Mariouteya", "المريوطية"],
  ["Sun Capital", "صن كابيتال"],
];
// EGP by number of stations travelled: [up to this many stations, fare].
export const BRT_FARES: [stations: number, egp: number][] = [[4, 5], [10, 10], [14, 15], [18, 20], [22, 25], [26, 30], [30, 35]];

// Booking pages of operators and ticket sellers. MASAR sells nothing and shows no prices for these.
export const BOOKING_LINKS = [
  { id: "enr", url: "https://obs.enr.gov.eg/o-city/obs/enr/railway/ar/booktickets" },
  { id: "swvl", url: "https://www.swvl.com/eg/travel" },
  { id: "bluebus", url: "https://bluebus.com.eg/" },
  { id: "gobus", url: "https://go-bus.com/" },
] as const;

// Alexandria while the Raml tram and the Abu Qir line are being rebuilt. The replacement lines and fares are as
// reported to the MASAR team (Dec 2026) and have not been confirmed with the operator.
export const ALEX_LINES: { en: string; ar: string; fare: string }[] = [
  { en: "Sidi Bishr ↔ Raml Station (Corniche)", ar: "سيدي بشر ↔ محطة الرمل (الكورنيش)", fare: "10" },
  { en: "Victoria ↔ Raml Station (Abu Qir Road)", ar: "فيكتوريا ↔ محطة الرمل (طريق أبو قير)", fare: "10" },
  { en: "Bakos ↔ Raml Station", ar: "باكوس ↔ محطة الرمل", fare: "10" },
  { en: "Victoria ↔ Raml Station (Corniche)", ar: "فيكتوريا ↔ محطة الرمل (الكورنيش)", fare: "10" },
  { en: "Bakos ↔ Victoria", ar: "باكوس ↔ فيكتوريا", fare: "6" },
  { en: "Bus 768: Misr Station ↔ Abu Qir (Corniche)", ar: "أتوبيس 768: محطة مصر ↔ أبو قير (الكورنيش)", fare: "" },
  { en: "Bus 260: Anfushi ↔ Abu Qir", ar: "أتوبيس 260: الأنفوشي ↔ أبو قير", fare: "" },
];

export const inAlexandria = (p: { lat: number; lon: number }) => p.lat > 31.0 && p.lat < 31.36 && p.lon > 29.6 && p.lon < 30.1;
