// Carl Davis: 61 M, left diabetic foot abscess with MRSA osteomyelitis and bacteremia. Incision and
// drainage with partial 4th metatarsal head resection 10/29, PICC 11/2, home on IV daptomycin 11/5.
// All names, values and dates are fictional.
import { assess, counter, given, io, labs, pocGlucose, scheduled, t, vital, vitalRows, type Charter, type TimelineAdministration, type Timeline } from '../../../db/timeline';

const next = counter();
// ED until 18:40 on 10/28, PACU after surgery on 10/29, then 4 West day and night nurses
const who: Charter = (stamp) => {
  if (stamp < t('10/28 18:40')) return 'nurse-ed';
  if (stamp >= t('10/29 10:20') && stamp < t('10/29 12:10')) return 'nurse-pacu';
  const hour = Number(stamp.slice(11, 13));
  return hour >= 7 && hour < 19 ? 'nurse-a' : 'nurse-c';
};

// Moderate correction scale. Before meals: 150–199 2 u, 200–249 4 u, 250–299 6 u, 300+ 8 u.
// Bedtime and 03:00: 200–249 2 u, 250–299 3 u, 300+ 4 u. Half dose while NPO.
const glucoseChecks: [string, number][] = [
  ['10/28 18:45', 298], ['10/28 21:00', 276], ['10/29 03:00', 232], ['10/29 07:30', 214], ['10/29 12:30', 246], ['10/29 16:30', 238], ['10/29 21:00', 222],
  ['10/30 03:00', 196], ['10/30 07:30', 188], ['10/30 11:30', 226], ['10/30 16:30', 212], ['10/30 21:00', 198],
  ['10/31 03:00', 172], ['10/31 07:30', 156], ['10/31 11:30', 188], ['10/31 16:30', 176], ['10/31 21:00', 164],
  ['11/1 07:30', 142], ['11/1 11:30', 178], ['11/1 16:30', 166], ['11/1 21:00', 154],
  ['11/2 07:30', 138], ['11/2 11:30', 172], ['11/2 16:30', 160], ['11/2 21:00', 150],
  ['11/3 07:30', 128], ['11/3 11:30', 168], ['11/3 16:30', 154], ['11/3 21:00', 146],
  ['11/4 07:30', 122], ['11/4 11:30', 164], ['11/4 16:30', 158], ['11/4 21:00', 140],
  ['11/5 07:30', 118],
];
const npo = (time: string) => time === '10/29 03:00' || time === '10/29 07:30';
function correctionUnits(time: string, value: number) {
  const night = time.endsWith('21:00') || time.endsWith('03:00');
  const units = night ? (value >= 300 ? 4 : value >= 250 ? 3 : value >= 200 ? 2 : 0) : (value >= 300 ? 8 : value >= 250 ? 6 : value >= 200 ? 4 : value >= 150 ? 2 : 0);
  return npo(time) ? units / 2 : units;
}
const correctionDoses: TimelineAdministration[] = [
  ...glucoseChecks.map(([time, value]) => {
    const units = correctionUnits(time, value);
    const stamp = t(time);
    return { id: next('mar'), medicationId: 'med-010', scheduledAt: stamp, status: units ? 'given' as const : 'held' as const, dose: `${units} units`, administeredAt: stamp, performerId: who(stamp), comment: units ? `POC glucose ${value}${npo(time) ? '; NPO, half dose' : ''}` : `POC glucose ${value}; no coverage needed` };
  }),
  // Checks still ahead on discharge morning
  ...['11/5 11:30', '11/5 16:30'].map((time) => ({ id: next('mar'), medicationId: 'med-010', scheduledAt: t(time), status: 'given' as const, dose: 'per scale', administeredAt: t(time), performerId: who(t(time)), comment: '' })),
];

export const carlDavis: Timeline = {
  key: 'carl',
  stages: [
    { name: 'Admission', at: t('10/28 21:30') },
    { name: 'Treatment underway', at: t('10/31 14:00') },
    { name: 'Early discharge planning', at: t('11/3 14:00') },
    { name: 'Discharge execution', at: t('11/5 10:00') },
  ],
  patient: {
    mrn: '00517764',
    name: { given: 'Carl', family: 'Davis' },
    birthDate: '1965-07-09',
    sex: 'M',
    allergies: ['Sulfonamide antibiotics (rash)'],
    codeStatus: 'Full code',
    profile: {
      language: 'English',
      location: 'Emergency Department',
      legalGuardian: 'None',
      primaryCoverage: 'Lakeshore Health PPO (employer-sponsored)',
      covidVaccine: 'Up to date (2025–26 dose 10/2025)',
      isolation: 'Contact (draining wound; MRSA screen pending)',
      expectedDischarge: 'Not yet set',
      gmlos: '6.8 days',
      heightCm: 178,
      attendingId: 'dr-lindqvist',
    },
    demographics: {
      preferredName: 'Carl',
      genderIdentity: 'Man',
      maritalStatus: 'Married',
      race: 'Black or African American',
      ethnicity: 'Not Hispanic or Latino',
      religion: 'Baptist',
      interpreterNeeded: false,
      address: '2406 Fulton Avenue, Millbrook, ST 40118',
      phone: '(555) 010-0163 (mobile)',
      email: 'carl.davis@example.com',
      employer: 'Warehouse supervisor, Tri-County Distribution',
      primaryCareProvider: 'Dr. Samuel Ortega, Eastside Primary Care',
      preferredPharmacy: 'Eastside Community Pharmacy, (555) 010-0477',
      secondaryCoverage: 'None',
      memberId: 'LHP 88204317-01',
      advanceDirective: 'None on file; discussed 10/28, wife Denise is his choice of decision-maker',
      emergencyContacts: [
        { name: 'Denise Davis', relationship: 'Wife', phone: '(555) 010-0177' },
        { name: 'Andre Davis', relationship: 'Son', phone: '(555) 010-0192' },
      ],
    },
    history: {
      medical: ['Type 2 diabetes mellitus, A1c 10.2% (2012)', 'Diabetic peripheral neuropathy, both feet (2019)', 'Essential hypertension (2014)', 'Hyperlipidemia (2014)', 'Obesity, BMI 32.8', 'Left great toe ulcer, healed (2024)'],
      surgical: ['Left great toe ulcer debridement in clinic (06/2024)', 'Right knee arthroscopy (2008)'],
      family: ['Mother: type 2 diabetes, below-knee amputation at 70', 'Father: hypertension, stroke at 66', 'Brother: type 2 diabetes'],
      social: ['Married; lives with wife Denise in a one-story home with 2 steps to enter', 'Warehouse supervisor, on his feet most of the shift; wears steel-toe boots', 'Former smoker, 20 pack-years, quit 2019', 'Alcohol: 2–3 beers on weekends', 'No recreational drug use', 'Wife works days as a dental office manager; son lives nearby', 'Checks glucose about twice a week; misses evening insulin about once a week'],
    },
  },
  changes: [
    { at: t('10/28 18:20'), profile: { isolation: 'Contact (MRSA)' } },
    { at: t('10/28 18:40'), profile: { location: '4 West Med-Surg (private room)' } },
    { at: t('10/31 12:30'), profile: { expectedDischarge: 'TBD — depends on ID antibiotic plan and PICC' } },
    { at: t('11/3 09:30'), profile: { expectedDischarge: '11/05/2026 (target, pending home infusion authorization)' } },
    { at: t('11/5 09:40'), profile: { expectedDischarge: '11/05/2026 — discharge order signed, leaving 14:00' } },
  ],

  encounters: [
    { id: 'enc-001', type: 'Inpatient', status: 'in-progress', department: '4 West Med-Surg', room: '421', providerId: 'dr-lindqvist', reason: 'Left diabetic foot abscess with MRSA osteomyelitis and bacteremia', startedAt: t('10/28 16:45'), endedAt: null },
    { id: 'enc-002', type: 'Emergency', status: 'finished', department: 'Emergency Department', room: 'ED 7', providerId: 'dr-nakamura', reason: 'Left foot redness, swelling and drainage; fever', startedAt: t('10/28 13:20'), endedAt: t('10/28 16:45') },
    { id: 'enc-003', type: 'Urgent Care', status: 'finished', department: 'Millbrook Urgent Care', room: 'Clinic', providerId: 'external', reason: 'Left foot redness; cephalexin 500 mg QID prescribed', startedAt: t('10/23 18:10'), endedAt: t('10/23 18:40') },
    { id: 'enc-004', type: 'Office Visit', status: 'finished', department: 'Eastside Primary Care', room: 'Clinic', providerId: 'external', reason: 'Diabetes follow-up; A1c 9.6%, glargine increased to 45 units', startedAt: t('07/15 08:30'), endedAt: t('07/15 09:00') },
    { id: 'enc-005', type: 'Office Visit', status: 'finished', department: 'Podiatry Clinic', room: 'Clinic', providerId: 'dr-ferreira', reason: 'Left great toe ulcer healed; diabetic shoes recommended', startedAt: t('09/10/2024 14:00'), endedAt: t('09/10/2024 14:20') },
    { id: 'enc-006', type: 'Office Visit', status: 'planned', department: 'Foot and Ankle Surgery Clinic', room: 'Clinic', providerId: 'dr-ferreira', reason: 'Post-op wound check, dressing plan and weight-bearing', startedAt: t('11/9 10:15'), endedAt: null, bookedAt: t('11/2 16:00') },
  ],

  assignments: [
    { id: 'asg-001', practitionerId: 'nurse-ed', startedAt: t('10/28 13:20'), endedAt: t('10/28 18:40') },
    { id: 'asg-002', practitionerId: 'dr-lindqvist', startedAt: t('10/28 16:45') },
    { id: 'asg-003', practitionerId: 'nurse-a', startedAt: t('10/28 18:40') },
    { id: 'asg-004', practitionerId: 'nurse-c', startedAt: t('10/28 19:00') },
    { id: 'asg-005', practitionerId: 'dr-ferreira', startedAt: t('10/28 19:15') },
    { id: 'asg-006', practitionerId: 'dr-haddad', startedAt: t('10/29 07:15') },
    { id: 'asg-007', practitionerId: 'pharm-a', startedAt: t('10/29 09:30') },
    { id: 'asg-008', practitionerId: 'nurse-pacu', startedAt: t('10/29 10:20'), endedAt: t('10/29 12:10') },
    { id: 'asg-009', practitionerId: 'nurse-wound', startedAt: t('10/30 11:00') },
    { id: 'asg-010', practitionerId: 'nurse-dm', startedAt: t('10/31 10:00') },
    { id: 'asg-011', practitionerId: 'pt-a', startedAt: t('10/31 11:00') },
    { id: 'asg-012', practitionerId: 'cm-a', startedAt: t('10/31 08:30') },
    { id: 'asg-013', practitionerId: 'nurse-vat', startedAt: t('11/2 07:00'), endedAt: t('11/2 08:00') },
  ],

  observations: [
    ...vitalRows([
      ['10/28 13:25', 101.4, 112, 138, 80, 20, 96, 0, 7],
      ['10/28 14:45', 100.8, 106, 132, 78, 18, 96, 0, 6],
      ['10/28 16:15', 100.4, 100, 140, 82, 18, 96, 0, 6],
      ['10/28 18:40', 100.2, 98, 142, 84, 18, 96, 0, 6],
      ['10/28 20:15', null, null, null, null, null, null, null, 4],
      ['10/28 21:15', 99.8, 96, 138, 82, 18, 96, 0, 4],
      ['10/29 01:00', 99.6, 92, 136, 80, 18, 96, 0, 4],
      ['10/29 05:00', 99.4, 90, 134, 78, 18, 97, 0, 4],
      ['10/29 08:00', 99.2, 88, 138, 80, 16, 97, 0, 4],
      ['10/29 10:30', 98.6, 84, 128, 74, 14, 98, 2, 3],
      ['10/29 11:30', 98.8, 86, 130, 76, 16, 97, 0, 3],
      ['10/29 12:20', 98.9, 88, 132, 76, 16, 97, 0, 6],
      ['10/29 16:00', 99.8, 92, 134, 78, 18, 96, 0, 4],
      ['10/29 20:00', 100.6, 96, 136, 80, 18, 96, 0, 5],
      ['10/30 00:00', 100.1, 94, 132, 78, 18, 96, 0, 3],
      ['10/30 04:00', 99.4, 88, 128, 76, 16, 97, 0, 3],
      ['10/30 08:00', 98.8, 84, 130, 76, 16, 97, 0, 3],
      ['10/30 12:00', 98.6, 82, 128, 74, 16, 97, 0, 3],
      ['10/30 16:00', 98.4, 80, 126, 74, 16, 98, 0, 2],
      ['10/30 20:00', 98.6, 82, 130, 76, 16, 97, 0, 3],
      ['10/31 00:00', 98.4, 78, 126, 72, 16, 97, 0, 2],
      ['10/31 04:00', 98.2, 76, 124, 72, 16, 97, 0, 2],
      ['10/31 08:00', 98.6, 78, 128, 76, 16, 97, 0, 3],
      ['10/31 12:00', 98.4, 80, 126, 74, 16, 98, 0, 3],
      ['10/31 13:40', 98.6, 78, 128, 76, 16, 97, 0, 2],
      ['10/31 20:00', 98.4, 76, 130, 78, 16, 97, 0, 3],
      ['11/1 00:00', 98.2, 74, 124, 72, 16, 97, 0, 2],
      ['11/1 08:00', 98.4, 76, 126, 74, 16, 98, 0, 3],
      ['11/1 16:00', 98.6, 78, 130, 78, 16, 97, 0, 2],
      ['11/2 00:00', 98.2, 72, 124, 72, 16, 97, 0, 2],
      ['11/2 08:00', 98.4, 74, 126, 74, 16, 98, 0, 2],
      ['11/2 16:00', 98.6, 76, 128, 76, 16, 97, 0, 2],
      ['11/3 00:00', 98.0, 72, 122, 72, 16, 97, 0, 1],
      ['11/3 08:00', 98.4, 74, 124, 72, 16, 98, 0, 2],
      ['11/3 13:40', 98.6, 76, 128, 74, 16, 97, 0, 2],
      ['11/3 16:00', 98.4, 74, 126, 74, 16, 98, 0, 2],
      ['11/4 00:00', 98.2, 70, 122, 70, 16, 97, 0, 1],
      ['11/4 08:00', 98.4, 72, 124, 72, 16, 98, 0, 2],
      ['11/4 16:00', 98.6, 74, 128, 76, 16, 97, 0, 2],
      ['11/5 00:00', 98.2, 70, 120, 70, 16, 97, 0, 1],
      ['11/5 08:00', 98.4, 72, 126, 74, 16, 98, 0, 2],
      ['11/5 09:30', 98.6, 74, 128, 76, 16, 97, 0, 2],
    ], who, next),
    vital(t('10/28 13:30'), 'weight', 104, 'nurse-ed', next),
    vital(t('10/31 06:00'), 'weight', 103.2, 'nurse-c', next),
    vital(t('11/3 06:00'), 'weight', 102.8, 'nurse-c', next),
    ...labs('10/28 13:40', { wbc: 17.8, 'hemoglobin-m': 13.2, 'hematocrit-m': 39.8, platelets: 412, neutrophils: 86 }, 'nurse-ed', next),
    ...labs('10/28 13:40', { sodium: 132, potassium: 4.6, chloride: 96, co2: 21, bun: 24, creatinine: 1.0, glucose: 342, calcium: 9.1, egfr: 84 }, 'nurse-ed', next),
    ...labs('10/28 13:40', { lactate: 2.4, crp: 142, esr: 78, hba1c: 10.2, albumin: 3.3, pt: 12.6, inr: 1.1 }, 'nurse-ed', next),
    ...labs('10/28 16:10', { lactate: 1.6 }, 'nurse-ed', next),
    ...labs('10/29 05:00', { wbc: 15.2, 'hemoglobin-m': 12.6, 'hematocrit-m': 37.9, platelets: 398, neutrophils: 82 }, 'nurse-c', next),
    ...labs('10/29 05:00', { sodium: 134, potassium: 4.3, chloride: 99, co2: 23, bun: 18, creatinine: 0.9, glucose: 228, calcium: 8.8, egfr: 89 }, 'nurse-c', next),
    ...labs('10/30 05:00', { wbc: 13.6, 'hemoglobin-m': 12.1, 'hematocrit-m': 36.4, platelets: 385, neutrophils: 78 }, 'nurse-c', next),
    ...labs('10/30 05:00', { sodium: 135, potassium: 4.2, chloride: 100, co2: 24, bun: 16, creatinine: 0.9, glucose: 204, calcium: 8.9, egfr: 89, crp: 118 }, 'nurse-c', next),
    ...labs('10/30 13:30', { 'vanc-trough': 22.4 }, 'nurse-a', next),
    ...labs('10/31 05:00', { wbc: 9.1, 'hemoglobin-m': 11.8, 'hematocrit-m': 35.6, platelets: 380, neutrophils: 70 }, 'nurse-c', next),
    ...labs('10/31 05:00', { sodium: 137, potassium: 4.1, chloride: 101, co2: 25, bun: 15, creatinine: 0.9, glucose: 156, calcium: 9.0, egfr: 89, crp: 61, esr: 64 }, 'nurse-c', next),
    ...labs('11/1 05:00', { wbc: 8.6, 'hemoglobin-m': 11.9, 'hematocrit-m': 35.8, platelets: 362, neutrophils: 66 }, 'nurse-c', next),
    ...labs('11/1 05:00', { sodium: 137, potassium: 4.2, chloride: 101, co2: 25, bun: 14, creatinine: 0.9, glucose: 148, calcium: 9.0, egfr: 89, crp: 49, ck: 142 }, 'nurse-c', next),
    ...labs('11/1 13:45', { 'vanc-trough': 15.8 }, 'nurse-a', next),
    ...labs('11/2 05:00', { wbc: 8.2, 'hemoglobin-m': 12.0, 'hematocrit-m': 36.1, platelets: 340, neutrophils: 64 }, 'nurse-c', next),
    ...labs('11/2 05:00', { sodium: 138, potassium: 4.3, chloride: 102, co2: 26, bun: 14, creatinine: 0.9, glucose: 138, calcium: 9.1, egfr: 89, crp: 38, esr: 58 }, 'nurse-c', next),
    ...labs('11/3 05:00', { wbc: 7.9, 'hemoglobin-m': 12.1, 'hematocrit-m': 36.4, platelets: 322 }, 'nurse-c', next),
    ...labs('11/3 05:00', { sodium: 138, potassium: 4.2, chloride: 101, co2: 26, bun: 13, creatinine: 0.9, glucose: 132, calcium: 9.2, egfr: 89, crp: 30 }, 'nurse-c', next),
    ...labs('11/4 05:00', { wbc: 7.6, 'hemoglobin-m': 12.2, 'hematocrit-m': 36.8, platelets: 310 }, 'nurse-c', next),
    ...labs('11/4 05:00', { sodium: 139, potassium: 4.1, chloride: 102, co2: 26, bun: 13, creatinine: 0.8, glucose: 124, calcium: 9.2, egfr: 98, crp: 22, ck: 156 }, 'nurse-c', next),
    ...labs('11/5 05:00', { wbc: 7.4, 'hemoglobin-m': 12.4, 'hematocrit-m': 37.2, platelets: 298 }, 'nurse-c', next),
    ...labs('11/5 05:00', { sodium: 139, potassium: 4.2, chloride: 102, co2: 27, bun: 12, creatinine: 0.9, glucose: 120, calcium: 9.3, egfr: 89 }, 'nurse-c', next),
    ...pocGlucose(glucoseChecks, who, next),
  ],

  conditions: [
    { id: 'cnd-001', display: 'Left diabetic foot abscess with osteomyelitis of 4th metatarsal head', code: 'M86.172', principal: true, notedAt: t('10/28 15:40') },
    { id: 'cnd-002', display: 'Sepsis due to MRSA, with bacteremia', code: 'A41.02', principal: false, notedAt: t('10/29 07:30') },
    { id: 'cnd-003', display: 'Type 2 diabetes mellitus with hyperglycemia and foot infection', code: 'E11.628', principal: false, notedAt: t('03/01/2012') },
    { id: 'cnd-004', display: 'Diabetic peripheral neuropathy', code: 'E11.42', principal: false, notedAt: t('05/14/2019') },
    { id: 'cnd-005', display: 'Essential hypertension', code: 'I10', principal: false, notedAt: t('04/02/2014') },
    { id: 'cnd-006', display: 'Hyperlipidemia', code: 'E78.5', principal: false, notedAt: t('04/02/2014') },
    { id: 'cnd-007', display: 'Obesity, BMI 32.8', code: 'E66.9', principal: false, notedAt: t('04/02/2014') },
    { id: 'cnd-008', display: 'MRSA colonization (nares)', code: 'Z22.322', principal: false, notedAt: t('10/28 18:20') },
    { id: 'cnd-009', display: 'Personal history of nicotine dependence', code: 'Z87.891', principal: false, notedAt: t('01/15/2019') },
  ],

  medications: [
    { id: 'med-h01', display: 'Metformin', dose: '1,000 mg', route: 'PO', frequency: 'twice daily with meals', kind: 'home', status: 'held', changes: [{ at: t('11/4 09:00'), status: 'active', comment: 'Restarted 11/4; Cr 0.8' }], indication: 'Type 2 diabetes', prescriberId: 'external', startedAt: t('03/01/2012'), comment: 'Held on admission (sepsis, IV contrast for MRI)' },
    { id: 'med-h02', display: 'Insulin glargine', dose: '45 units', route: 'SC', frequency: 'nightly', kind: 'home', status: 'held', changes: [{ at: t('11/4 16:30'), status: 'discontinued', comment: 'Changed: glargine 40 units nightly plus lispro 8 units with meals (new regimen)' }], indication: 'Type 2 diabetes', prescriberId: 'external', startedAt: t('07/15 09:00'), comment: 'Replaced in hospital by glargine 36 units' },
    { id: 'med-h03', display: 'Lisinopril', dose: '10 mg', route: 'PO', frequency: 'daily', kind: 'home', indication: 'Hypertension, kidney protection', prescriberId: 'external', startedAt: t('04/02/2014'), comment: 'Continued' },
    { id: 'med-h04', display: 'Atorvastatin', dose: '40 mg', route: 'PO', frequency: 'nightly', kind: 'home', changes: [{ at: t('11/2 08:00'), status: 'held', comment: 'Hold while on daptomycin per ID (CK monitoring); PCP to restart' }], indication: 'Hyperlipidemia', prescriberId: 'external', startedAt: t('04/02/2014'), comment: 'Continued' },
    { id: 'med-h05', display: 'Gabapentin', dose: '300 mg', route: 'PO', frequency: 'three times daily', kind: 'home', indication: 'Diabetic neuropathy', prescriberId: 'external', startedAt: t('05/14/2019'), comment: 'Continued' },
    { id: 'med-h06', display: 'Cephalexin', dose: '500 mg', route: 'PO', frequency: 'four times daily', kind: 'home', changes: [{ at: t('10/28 16:45'), status: 'discontinued', comment: 'Stopped on admission: infection progressed after 5 days' }], indication: 'Left foot cellulitis (urgent care 10/23)', prescriberId: 'external', startedAt: t('10/23 18:40'), comment: 'Taking since 10/23' },

    { id: 'med-001', display: 'Acetaminophen', dose: '1,000 mg', route: 'PO', frequency: 'once', kind: 'scheduled', indication: 'Fever (ED)', prescriberId: 'dr-nakamura', startedAt: t('10/28 13:40'), endedAt: t('10/28 13:45'), endStatus: 'completed', comment: '' },
    { id: 'med-002', display: 'Lactated Ringer\'s bolus', dose: '1,000 mL', route: 'IV', frequency: 'once over 1 hour', kind: 'scheduled', indication: 'Sepsis, lactate 2.4', prescriberId: 'dr-nakamura', startedAt: t('10/28 14:05'), endedAt: t('10/28 15:10'), endStatus: 'completed', comment: '' },
    { id: 'med-003', display: 'Vancomycin loading dose', dose: '2,000 mg', route: 'IV', frequency: 'once', kind: 'scheduled', indication: 'Diabetic foot infection, sepsis', prescriberId: 'dr-nakamura', startedAt: t('10/28 14:25'), endedAt: t('10/28 16:30'), endStatus: 'completed', comment: '~20 mg/kg' },
    { id: 'med-004', display: 'Piperacillin-tazobactam', dose: '4.5 g', route: 'IV', frequency: 'every 6 hours', kind: 'scheduled', indication: 'Empiric gram-negative and anaerobic coverage', prescriberId: 'dr-lindqvist', startedAt: t('10/28 14:35'), endedAt: t('10/30 14:00'), comment: '', endComment: 'Stopped 10/30: MRSA only on all cultures' },
    { id: 'med-005', display: 'Lactated Ringer\'s', dose: '100 mL/hr', route: 'IV', frequency: 'continuous', kind: 'continuous', indication: 'Maintenance while NPO for OR', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:50'), endedAt: t('10/29 18:00'), comment: '' },
    { id: 'med-006', display: 'Vancomycin (pharmacy to dose)', dose: '1,500 mg', route: 'IV', frequency: 'every 12 hours', kind: 'scheduled', indication: 'MRSA bacteremia and osteomyelitis; AUC goal 400–600', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), endedAt: t('10/30 15:00'), comment: '', endComment: 'Re-dosed 10/30 for trough 22.4' },
    { id: 'med-007', display: 'Vancomycin (pharmacy to dose)', dose: '1,250 mg', route: 'IV', frequency: 'every 12 hours', kind: 'scheduled', indication: 'MRSA bacteremia and osteomyelitis; AUC goal 400–600', prescriberId: 'pharm-a', startedAt: t('10/30 15:00'), endedAt: t('11/2 08:00'), comment: 'Re-dosed for trough 22.4; next level 11/1', endComment: 'Switched to daptomycin via PICC 11/2' },
    { id: 'med-008', display: 'Insulin glargine', dose: '36 units', route: 'SC', frequency: 'nightly at 21:00', kind: 'scheduled', indication: 'Type 2 diabetes (80% of home dose while NPO and septic)', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), endedAt: t('10/30 10:00'), comment: '' },
    { id: 'med-009', display: 'Insulin glargine', dose: '40 units', route: 'SC', frequency: 'nightly at 21:00', kind: 'scheduled', indication: 'Type 2 diabetes', prescriberId: 'dr-lindqvist', startedAt: t('10/30 10:00'), comment: 'Increased from 36 units' },
    { id: 'med-010', display: 'Insulin lispro correction (moderate dose)', dose: 'per scale', route: 'SC', frequency: 'before meals and at bedtime (and 03:00 through 10/31)', kind: 'scheduled', indication: 'Hyperglycemia', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), comment: 'AC: 150–199 2 u, 200–249 4 u, 250–299 6 u, ≥ 300 8 u. HS/03:00: 200–249 2 u, 250–299 3 u, ≥ 300 4 u' },
    { id: 'med-011', display: 'Insulin lispro', dose: '8 units', route: 'SC', frequency: 'three times daily with meals', kind: 'scheduled', indication: 'Type 2 diabetes, mealtime coverage', prescriberId: 'dr-lindqvist', startedAt: t('10/30 10:00'), comment: 'Hold if eating < 50% of meal' },
    { id: 'med-012', display: 'Heparin', dose: '5,000 units', route: 'SC', frequency: 'every 8 hours', kind: 'scheduled', indication: 'VTE prophylaxis', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), comment: '' },
    { id: 'med-013', display: 'Acetaminophen', dose: '650 mg', route: 'PO', frequency: 'every 6 hours as needed', kind: 'prn', indication: 'Mild pain or fever over 100.4 °F', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), comment: 'Max 3 g/day' },
    { id: 'med-014', display: 'Oxycodone', dose: '5 mg', route: 'PO', frequency: 'every 6 hours as needed', kind: 'prn', indication: 'Severe pain (7–10), or before dressing changes', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), comment: '' },
    { id: 'med-015', display: 'Ondansetron', dose: '4 mg', route: 'IV', frequency: 'every 8 hours as needed', kind: 'prn', indication: 'Nausea or vomiting', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), comment: '' },
    { id: 'med-016', display: 'Gabapentin', dose: '300 mg', route: 'PO', frequency: 'three times daily', kind: 'scheduled', indication: 'Diabetic neuropathy', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), comment: '' },
    { id: 'med-017', display: 'Lisinopril', dose: '10 mg', route: 'PO', frequency: 'daily', kind: 'scheduled', indication: 'Hypertension', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), comment: 'Hold for SBP < 100' },
    { id: 'med-018', display: 'Atorvastatin', dose: '40 mg', route: 'PO', frequency: 'nightly', kind: 'scheduled', indication: 'Hyperlipidemia', prescriberId: 'dr-lindqvist', startedAt: t('10/28 18:00'), endedAt: t('11/2 08:00'), comment: '', endComment: 'Held during daptomycin per ID (myopathy risk)' },
    { id: 'med-019', display: 'Daptomycin', dose: '850 mg', route: 'IV', frequency: 'every 24 hours', kind: 'scheduled', indication: 'MRSA osteomyelitis with bacteremia; 8 mg/kg; 6 weeks from 10/29, through 12/10', prescriberId: 'dr-haddad', startedAt: t('11/2 08:00'), comment: 'Via PICC. Weekly CK; report muscle pain' },
    { id: 'med-020', display: 'Sodium chloride 0.9% flush', dose: '10 mL', route: 'IV', frequency: 'every 12 hours and before/after each dose', kind: 'scheduled', indication: 'PICC patency', prescriberId: 'dr-lindqvist', startedAt: t('11/2 08:00'), comment: '' },
    { id: 'med-021', display: 'Polyethylene glycol 3350', dose: '17 g', route: 'PO', frequency: 'daily as needed', kind: 'prn', indication: 'Constipation', prescriberId: 'dr-lindqvist', startedAt: t('10/29 12:00'), comment: '' },
    { id: 'med-022', display: 'Metformin', dose: '1,000 mg', route: 'PO', frequency: 'twice daily with meals', kind: 'scheduled', indication: 'Type 2 diabetes', prescriberId: 'dr-lindqvist', startedAt: t('11/4 09:00'), comment: 'Restarted; Cr 0.8' },
  ],

  administrations: [
    ...given('med-001', [['10/28 13:45', '1,000 mg', 'T 101.4']], who, next),
    ...given('med-002', [['10/28 14:10', '1,000 mL', 'Bolus over 1 hour; lactate 2.4']], who, next),
    ...given('med-003', [['10/28 14:30', '2,000 mg', 'Infused over 2 hours']], who, next),
    ...scheduled('med-004', '4.5 g', ['02:40', '08:40', '14:40', '20:40'], '10/28 14:40', '10/30 08:40', who, next, {
      '10/29 08:40': { comment: 'Given in OR by anesthesia before incision' },
    }),
    ...given('med-005', [
      ['10/28 18:50', '100 mL/hr', 'Started on arrival', 'new-bag'],
      ['10/29 04:50', '100 mL/hr', 'New 1,000 mL bag', 'new-bag'],
      ['10/29 12:20', '100 mL/hr', 'Back from PACU, rate verified', 'rate-verified'],
      ['10/29 18:00', '0 mL/hr', 'Stopped; tolerating diet', 'stopped'],
    ], who, next),
    ...given('med-006', [['10/29 02:30', '1,500 mg'], ['10/29 14:30', '1,500 mg'], ['10/30 02:30', '1,500 mg'], ['10/30 14:30', '1,500 mg', 'Held: trough 22.4 at 13:30; pharmacy re-dosing', 'held']], who, next),
    ...scheduled('med-007', '1,250 mg', ['02:30', '14:30'], '10/31 02:30', '11/2 02:30', who, next, { '11/2 02:30': { comment: 'Final vancomycin dose; daptomycin to start via PICC' } }),
    ...given('med-008', [['10/28 21:00', '36 units'], ['10/29 21:00', '36 units']], who, next),
    ...scheduled('med-009', '40 units', ['21:00'], '10/30 21:00', '11/5 21:00', who, next),
    ...correctionDoses,
    ...scheduled('med-011', '8 units', ['07:30', '11:30', '16:30'], '10/30 11:30', '11/5 16:30', who, next),
    ...scheduled('med-012', '5,000 units', ['06:00', '14:00', '22:00'], '10/28 22:00', '11/5 14:00', who, next, { '10/29 06:00': { status: 'held', comment: 'Held morning of surgery per podiatry' } }),
    ...given('med-013', [['10/28 20:15', '650 mg', 'T 100.2, pain 6/10'], ['10/29 13:00', '650 mg', 'Post-op pain'], ['10/29 20:15', '650 mg', 'T 100.6'], ['10/30 00:30', '650 mg', 'T 100.1'], ['10/30 09:00', '650 mg', 'Before dressing change'], ['10/31 21:00', '650 mg', 'Foot ache'], ['11/2 21:00', '650 mg', 'PICC arm soreness'], ['11/4 10:00', '650 mg', 'Before dressing change']], who, next),
    ...given('med-014', [['10/28 19:15', '5 mg', 'Pain 6/10 left foot'], ['10/29 13:15', '5 mg', 'Post-op pain 6/10'], ['10/29 19:30', '5 mg', 'Pain 6/10'], ['10/30 02:00', '5 mg', 'Pain 5/10, woke'], ['10/30 09:30', '5 mg', 'Before first dressing change'], ['10/30 18:00', '5 mg', 'Pain 5/10'], ['10/31 09:30', '5 mg', 'Before dressing change'], ['11/1 09:30', '5 mg', 'Before dressing change'], ['11/2 09:30', '5 mg', 'Before dressing change'], ['11/3 09:15', '5 mg', 'Before dressing change'], ['11/4 09:15', '5 mg', 'Before dressing change with wife observing'], ['11/5 08:00', '5 mg', 'Before final dressing change']], who, next),
    ...given('med-015', [['10/29 13:30', '4 mg', 'Post-op nausea']], who, next),
    ...scheduled('med-016', '300 mg', ['09:00', '14:00', '21:00'], '10/28 21:00', '11/5 14:00', who, next, { '10/29 14:00': { late: 30, comment: 'Given late, back from PACU' } }),
    ...scheduled('med-017', '10 mg', ['09:00'], '10/29 09:00', '11/5 09:00', who, next, { '10/29 09:00': { status: 'held', comment: 'In OR' } }),
    ...scheduled('med-018', '40 mg', ['21:00'], '10/28 21:00', '11/1 21:00', who, next),
    ...scheduled('med-019', '850 mg', ['08:30'], '11/2 08:30', '11/5 08:30', who, next, {
      '11/2 08:30': { comment: 'Dose 1 via new PICC' }, '11/3 08:30': { comment: 'Dose 2' }, '11/4 08:30': { comment: 'Dose 3; patient pushed with RN coaching' }, '11/5 08:30': { comment: 'Dose 4; next due Fri 11/6 at home' },
    }),
    ...scheduled('med-020', '10 mL', ['09:00', '21:00'], '11/2 21:00', '11/5 21:00', who, next, { '11/5 09:00': { late: 55, comment: 'Flushed and capped for discharge' } }),
    ...given('med-021', [['10/31 09:00', '17 g', 'No BM since 10/27']], who, next),
    ...scheduled('med-022', '1,000 mg', ['08:00', '17:00'], '11/4 17:00', '11/5 17:00', who, next),
  ],

  orders: [
    { id: 'ord-001', category: 'Imaging', display: 'XR left foot, 3 views', detail: 'Diabetic foot infection; evaluate for gas or osteomyelitis', priority: 'STAT', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/28 13:35'), endedAt: t('10/28 14:50') },
    { id: 'ord-002', category: 'Labs', display: 'CBC with differential, BMP, lactate, CRP, ESR, HbA1c, albumin, PT/INR', detail: 'Sepsis workup', priority: 'STAT', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/28 13:35'), endedAt: t('10/28 15:00') },
    { id: 'ord-003', category: 'Labs', display: 'Blood cultures x2 (before antibiotics)', detail: 'Two peripheral sites', priority: 'STAT', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/28 13:35'), endedAt: t('10/30 16:00') },
    { id: 'ord-004', category: 'Labs', display: 'Wound culture, deep (plantar abscess)', detail: 'Aerobic and anaerobic', priority: 'STAT', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/28 13:50'), endedAt: t('10/31 09:00') },
    { id: 'ord-005', category: 'Cardiology', display: 'ECG 12-lead', detail: 'Tachycardia', priority: 'STAT', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/28 13:40'), endedAt: t('10/28 14:00') },
    { id: 'ord-006', category: 'Imaging', display: 'XR chest, 1 view', detail: 'Sepsis', priority: 'Urgent', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/28 13:40'), endedAt: t('10/28 14:40') },
    { id: 'ord-007', category: 'Imaging', display: 'MRI left foot with and without contrast', detail: 'Abscess and osteomyelitis; Cr 1.0', priority: 'Urgent', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/28 15:00'), endedAt: t('10/29 07:50') },
    { id: 'ord-008', category: 'Cardiology', display: 'Ankle-brachial index, bilateral', detail: 'Assess perfusion before surgery', priority: 'Urgent', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/28 15:00'), endedAt: t('10/28 16:10') },
    { id: 'ord-009', category: 'Admission', display: 'Admit to inpatient', detail: 'Hospital Medicine, 4 West Med-Surg private room; attending Dr. Lindqvist', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45') },
    { id: 'ord-010', category: 'Code Status', display: 'Full code', detail: 'Confirmed with patient', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45') },
    { id: 'ord-011', category: 'Nursing', display: 'Contact precautions', detail: 'Draining wound; private room; gown and gloves', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45'), changes: [{ at: t('10/28 18:20'), status: 'active', detail: 'MRSA: nares PCR positive 10/28. Private room; gown and gloves; dedicated equipment' }] },
    { id: 'ord-012', category: 'Labs', display: 'MRSA/MSSA nares PCR', detail: '', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45'), endedAt: t('10/28 18:20') },
    { id: 'ord-013', category: 'Diet', display: 'Consistent carbohydrate diet', detail: '75 g carbohydrate per meal', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45') },
    { id: 'ord-014', category: 'Diet', display: 'NPO after midnight', detail: 'OR 10/29 morning; sips with medications', priority: 'Routine', mode: 'standard', orderedById: 'dr-ferreira', enteredById: 'dr-ferreira', orderedAt: t('10/28 19:30'), endedAt: t('10/29 12:00') },
    { id: 'ord-015', category: 'Activity', display: 'Non-weight-bearing left foot; elevate left leg', detail: 'Bed to chair with assist', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45'), endedAt: t('10/29 14:00'), endStatus: 'discontinued' },
    { id: 'ord-016', category: 'Activity', display: 'Heel weight-bearing left foot in post-op offloading shoe', detail: 'Crutches; no weight on forefoot', priority: 'Routine', mode: 'standard', orderedById: 'dr-ferreira', enteredById: 'dr-ferreira', orderedAt: t('10/29 14:00') },
    { id: 'ord-017', category: 'Nursing', display: 'Vital signs every 4 hours', detail: 'Notify for temp ≥ 101.0 °F, HR > 110, SBP < 95, SpO2 < 92%', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45'), changes: [{ at: t('11/1 08:00'), status: 'active', detail: 'Every 8 hours (stable)' }] },
    { id: 'ord-018', category: 'Nursing', display: 'POC glucose before meals, at bedtime and 03:00', detail: 'Moderate correction scale; notify for < 70 or > 350', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45'), changes: [{ at: t('10/31 08:00'), status: 'active', detail: 'Before meals and at bedtime (03:00 check stopped)' }] },
    { id: 'ord-019', category: 'Nursing', display: 'Skin and foot check every shift', detail: 'Both feet and heels; neuropathy', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45') },
    { id: 'ord-020', category: 'Nursing', display: 'Fall precautions', detail: 'Neuropathy, NWB/heel WB left foot', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45') },
    { id: 'ord-021', category: 'Labs', display: 'Vancomycin levels per pharmacy', detail: 'AUC-guided dosing', priority: 'Routine', mode: 'protocol', orderedById: 'dr-lindqvist', enteredById: 'pharm-a', orderedAt: t('10/29 09:40'), cosignedAt: t('10/29 15:00'), endedAt: t('11/2 08:00'), endStatus: 'discontinued' },
    { id: 'ord-022', category: 'Labs', display: 'CBC, BMP daily (AM)', detail: '', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:45') },
    { id: 'ord-023', category: 'Consults', display: 'Consult foot and ankle surgery', detail: 'Plantar abscess with osteomyelitis; needs OR', priority: 'Urgent', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:50') },
    { id: 'ord-024', category: 'Consults', display: 'Consult infectious disease', detail: 'Diabetic foot osteomyelitis, sepsis', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:50') },
    { id: 'ord-025', category: 'Consults', display: 'Consult diabetes educator', detail: 'A1c 10.2%; insulin regimen change', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:50') },
    { id: 'ord-026', category: 'Consults', display: 'Consult wound care nurse', detail: 'Post-op open wound, packing teaching', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/28 16:50') },
    { id: 'ord-027', category: 'Surgery', display: 'Incision and drainage left foot, partial 4th metatarsal head resection, bone biopsy', detail: 'General anesthesia; bone for culture and pathology including proximal margin', priority: 'Urgent', mode: 'standard', orderedById: 'dr-ferreira', enteredById: 'dr-ferreira', orderedAt: t('10/28 19:30'), endedAt: t('10/29 10:15') },
    { id: 'ord-028', category: 'Nursing', display: 'Wound care: moist-to-dry saline packing daily and as needed', detail: 'Plantar wound left foot; premedicate 30 min before', priority: 'Routine', mode: 'standard', orderedById: 'dr-ferreira', enteredById: 'dr-ferreira', orderedAt: t('10/29 11:00') },
    { id: 'ord-029', category: 'Labs', display: 'Repeat blood cultures x2', detail: 'Clearance after MRSA bacteremia; draw 10/30 AM', priority: 'Routine', mode: 'standard', orderedById: 'dr-haddad', enteredById: 'dr-haddad', orderedAt: t('10/29 16:00'), endedAt: t('11/2 06:00') },
    { id: 'ord-030', category: 'Cardiology', display: 'Echocardiogram, transthoracic', detail: 'MRSA bacteremia; evaluate for endocarditis', priority: 'Urgent', mode: 'standard', orderedById: 'dr-haddad', enteredById: 'dr-haddad', orderedAt: t('10/29 16:00'), endedAt: t('10/30 13:30') },
    { id: 'ord-031', category: 'Therapy', display: 'PT evaluate and treat', detail: 'Crutch training, heel weight-bearing left, stairs', priority: 'Routine', mode: 'standard', orderedById: 'dr-ferreira', enteredById: 'dr-ferreira', orderedAt: t('10/29 14:00') },
    { id: 'ord-032', category: 'Labs', display: 'CRP daily', detail: 'Trend response', priority: 'Routine', mode: 'standard', orderedById: 'dr-haddad', enteredById: 'dr-haddad', orderedAt: t('10/29 16:00') },
    { id: 'ord-033', category: 'Consults', display: 'Consult case management', detail: 'Likely home IV antibiotics; commercial insurance', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/31 08:30') },
    { id: 'ord-034', category: 'Nursing', display: 'PICC placement (vascular access team)', detail: 'Once repeat blood cultures negative ≥ 48 h (target 11/2); single lumen; 6 weeks IV antibiotics', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('10/31 10:00'), endedAt: t('11/2 07:45') },
    { id: 'ord-035', category: 'Labs', display: 'Creatine kinase, baseline before daptomycin', detail: '', priority: 'Routine', mode: 'standard', orderedById: 'dr-haddad', enteredById: 'dr-haddad', orderedAt: t('10/31 10:00'), endedAt: t('11/1 07:00') },
    { id: 'ord-036', category: 'Equipment', display: 'Crutches, adjustable', detail: 'Fitted by PT', priority: 'Routine', mode: 'standard', orderedById: 'dr-ferreira', enteredById: 'pt-a', orderedAt: t('10/31 11:00'), endedAt: t('10/31 11:30') },
    { id: 'ord-037', category: 'Equipment', display: 'Post-op offloading shoe, left', detail: 'Dispensed by podiatry', priority: 'Routine', mode: 'standard', orderedById: 'dr-ferreira', enteredById: 'dr-ferreira', orderedAt: t('11/1 08:30'), endedAt: t('11/1 10:30') },
    { id: 'ord-038', category: 'Imaging', display: 'XR chest, 1 view (PICC tip confirmation)', detail: '', priority: 'STAT', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'nurse-vat', orderedAt: t('11/2 07:45'), endedAt: t('11/2 08:05') },
    { id: 'ord-039', category: 'Referrals', display: 'Home infusion pharmacy: daptomycin 850 mg IV daily through 12/10', detail: 'PICC supplies, delivery before discharge, nurse training. Prior authorization submitted to insurer 11/2', priority: 'Routine', mode: 'standard', orderedById: 'dr-haddad', enteredById: 'cm-a', orderedAt: t('11/2 15:30'), changes: [{ at: t('11/4 11:30'), status: 'active', detail: 'Prior authorization approved 11/4. Delivery to home Thu 11/5 15:00 confirmed' }] },
    { id: 'ord-040', category: 'Referrals', display: 'Home health referral: RN', detail: 'Observe first home dose Fri 11/6; weekly PICC dressing change and labs; wound packing support', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'cm-a', orderedAt: t('11/2 15:30'), changes: [{ at: t('11/3 11:00'), status: 'active', detail: 'Accepted by Northside Home Health; start date pending infusion authorization' }, { at: t('11/4 14:00'), status: 'active', detail: 'First visit confirmed Fri 11/6 AM to observe dose 5' }] },
    { id: 'ord-041', category: 'Referrals', display: 'Follow-up: Foot and ankle surgery (Dr. Ferreira)', detail: 'Wound check, dressing plan and weight-bearing', priority: 'Routine', mode: 'standard', orderedById: 'dr-ferreira', enteredById: 'dr-ferreira', orderedAt: t('11/2 16:00'), changes: [{ at: t('11/2 16:00'), status: 'active', detail: 'Booked Mon 11/9 10:15' }] },
    { id: 'ord-042', category: 'Referrals', display: 'Follow-up: Primary care (Dr. Ortega) within 2 weeks', detail: 'BP, statin restart plan, ongoing antibiotic lab review', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('11/3 09:00') },
    { id: 'ord-043', category: 'Referrals', display: 'Referral: Endocrinology', detail: 'A1c 10.2%, new basal-bolus regimen', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('11/3 09:00') },
    { id: 'ord-044', category: 'Equipment', display: 'Diabetes supplies: glucometer, strips, lancets, pen needles, sharps container', detail: 'Prescriptions to send; teaching in progress', priority: 'Routine', mode: 'standard', status: 'pended', orderedById: 'dr-lindqvist', enteredById: 'nurse-dm', orderedAt: t('11/3 10:00'), changes: [{ at: t('11/5 09:50'), status: 'completed', detail: 'Sent to Eastside Community Pharmacy; wife to pick up' }] },
    { id: 'ord-045', category: 'Equipment', display: 'Wound supplies: saline, packing gauze, ABD pads, tape (2-week supply)', detail: 'Not yet arranged; check coverage', priority: 'Routine', mode: 'standard', status: 'pended', orderedById: 'dr-ferreira', enteredById: 'cm-a', orderedAt: t('11/3 11:30') },
    { id: 'ord-046', category: 'Labs', display: 'Weekly labs via home health: CBC with differential, BMP, CK, CRP, ESR', detail: 'First draw Mon 11/9; results to ID and PCP. Needs ID signature before discharge', priority: 'Routine', mode: 'standard', status: 'pended', orderedById: 'dr-haddad', enteredById: 'dr-lindqvist', orderedAt: t('11/4 16:00') },
    { id: 'ord-047', category: 'Medications', display: 'Insulin glargine pen 100 units/mL (discharge prescription)', detail: '40 units SC nightly', priority: 'Routine', mode: 'standard', status: 'pended', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('11/4 16:30'), releaseOn: 'Discharge', changes: [{ at: t('11/5 09:50'), status: 'completed', detail: '40 units SC nightly. Sent to Eastside Community Pharmacy' }] },
    { id: 'ord-048', category: 'Medications', display: 'Insulin lispro pen 100 units/mL (discharge prescription)', detail: '8 units SC with meals plus correction scale', priority: 'Routine', mode: 'standard', status: 'pended', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('11/4 16:30'), releaseOn: 'Discharge', changes: [{ at: t('11/5 09:50'), status: 'completed', detail: '8 units with meals plus correction. Sent to Eastside Community Pharmacy' }] },
    { id: 'ord-049', category: 'Medications', display: 'Oxycodone 5 mg tablet (discharge prescription)', detail: 'Every 6 hours as needed before dressing changes; #8, no refills', priority: 'Routine', mode: 'standard', status: 'pended', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('11/4 16:30'), releaseOn: 'Discharge', changes: [{ at: t('11/5 09:50'), status: 'completed', detail: '#8, no refills. Sent to Eastside Community Pharmacy' }] },
    { id: 'ord-050', category: 'Discharge', display: 'Discharge patient', detail: 'Disposition: home with wife; home infusion and home health RN · Condition: stable · Diet: consistent carbohydrate · Activity: heel weight-bearing left foot in offloading shoe with crutches', priority: 'Routine', mode: 'standard', orderedById: 'dr-lindqvist', enteredById: 'dr-lindqvist', orderedAt: t('11/5 09:40') },
  ],

  reports: [
    { id: 'rpt-001', category: 'imaging', display: 'XR left foot, 3 views', orderedById: 'dr-nakamura', performer: 'Dr. Grace Liu, Radiology', performedAt: t('10/28 14:15'), versions: [{ at: t('10/28 14:50'), status: 'final', findings: 'Soft tissue swelling of the lateral forefoot and plantar midfoot. No soft tissue gas. Subtle lucency and cortical irregularity of the 4th metatarsal head. Healed deformity at the great toe. Vascular calcification.', impression: 'Soft tissue swelling. Subtle 4th metatarsal head lucency, concerning for early osteomyelitis; MRI recommended.' }] },
    { id: 'rpt-002', category: 'imaging', display: 'MRI left foot with and without contrast', orderedById: 'dr-nakamura', performer: 'Dr. Grace Liu, Radiology', performedAt: t('10/28 17:00'), versions: [
      { at: t('10/28 18:15'), status: 'preliminary', findings: 'Preliminary read: rim-enhancing plantar fluid collection, about 2 cm, deep to the 4th metatarsal head. Marrow edema of the 4th metatarsal head.', impression: 'Preliminary: plantar abscess with probable 4th metatarsal head osteomyelitis. Final report to follow.' },
      { at: t('10/29 07:50'), status: 'final', findings: 'Rim-enhancing plantar abscess 2.1 x 1.4 x 1.2 cm deep to the 4th metatarsal head, tracking toward the skin ulcer. Low T1 and high T2 marrow signal with enhancement in the 4th metatarsal head, consistent with osteomyelitis. Remaining metatarsals normal. Diffuse soft tissue edema (cellulitis). No septic joint.', impression: '2.1 cm plantar abscess. Acute osteomyelitis of the 4th metatarsal head.' },
    ] },
    { id: 'rpt-003', category: 'cardiology', display: 'ECG 12-lead', orderedById: 'dr-nakamura', performer: 'Dr. Ken Nakamura, Emergency Medicine', performedAt: t('10/28 13:50'), versions: [{ at: t('10/28 14:00'), status: 'final', findings: 'Sinus tachycardia at 108. Normal axis and intervals. No ST changes.', impression: 'Sinus tachycardia. Otherwise normal ECG.', measurements: [{ label: 'Rhythm', value: 'Sinus tachycardia', abnormal: true }, { label: 'Rate', value: '108 bpm', abnormal: true }, { label: 'PR', value: '154 ms', abnormal: false }, { label: 'QRS', value: '88 ms', abnormal: false }, { label: 'QTc', value: '442 ms', abnormal: false }] }] },
    { id: 'rpt-004', category: 'imaging', display: 'XR chest, 1 view', orderedById: 'dr-nakamura', performer: 'Dr. Grace Liu, Radiology', performedAt: t('10/28 14:20'), versions: [{ at: t('10/28 14:40'), status: 'final', findings: 'Lungs clear. Heart size normal. No effusion.', impression: 'No acute cardiopulmonary process.' }] },
    { id: 'rpt-005', category: 'cardiology', display: 'Ankle-brachial index, bilateral', orderedById: 'dr-nakamura', performer: 'Vascular Laboratory', performedAt: t('10/28 15:30'), versions: [{ at: t('10/28 16:10'), status: 'final', findings: 'Right ABI 1.12, left ABI 1.10. Triphasic Doppler waveforms at both posterior tibial and dorsalis pedis arteries. Toe pressures adequate.', impression: 'No hemodynamically significant arterial disease. Adequate perfusion for wound healing.', measurements: [{ label: 'Right ABI', value: '1.12', abnormal: false }, { label: 'Left ABI', value: '1.10', abnormal: false }] }] },
    { id: 'rpt-006', category: 'microbiology', display: 'Blood culture #1 (right antecubital)', orderedById: 'dr-nakamura', performer: 'Clinical Microbiology Laboratory', performedAt: t('10/28 13:40'), versions: [
      { at: t('10/28 13:40'), status: 'pending', findings: 'No growth to date.', impression: 'In progress.' },
      { at: t('10/29 06:20'), status: 'preliminary', findings: 'Gram-positive cocci in clusters in aerobic and anaerobic bottles at 16 hours. Critical value called to Taylor Nguyen, RN at 06:25.', impression: 'Gram-positive cocci in clusters. Identification and susceptibilities to follow.' },
      { at: t('10/30 16:00'), status: 'final', findings: 'Staphylococcus aureus, methicillin-resistant (MRSA), 2 of 2 bottles. Susceptible: vancomycin (MIC 1), daptomycin, linezolid, doxycycline, trimethoprim-sulfamethoxazole. Resistant: oxacillin, clindamycin (inducible), erythromycin.', impression: 'MRSA bacteremia.', measurements: [{ label: 'Organism', value: 'MRSA', abnormal: true }, { label: 'Vancomycin', value: 'S (MIC 1)', abnormal: false }, { label: 'Daptomycin', value: 'S', abnormal: false }, { label: 'Oxacillin', value: 'R', abnormal: true }] },
    ] },
    { id: 'rpt-007', category: 'microbiology', display: 'Blood culture #2 (left hand)', orderedById: 'dr-nakamura', performer: 'Clinical Microbiology Laboratory', performedAt: t('10/28 13:50'), versions: [
      { at: t('10/28 13:50'), status: 'pending', findings: 'No growth to date.', impression: 'In progress.' },
      { at: t('10/29 06:20'), status: 'preliminary', findings: 'Gram-positive cocci in clusters in aerobic bottle at 17 hours.', impression: 'Gram-positive cocci in clusters.' },
      { at: t('10/30 16:00'), status: 'final', findings: 'Staphylococcus aureus, methicillin-resistant (MRSA). Susceptibilities as in culture #1.', impression: 'MRSA bacteremia.', measurements: [{ label: 'Organism', value: 'MRSA', abnormal: true }] },
    ] },
    { id: 'rpt-008', category: 'microbiology', display: 'Wound culture, deep plantar', orderedById: 'dr-nakamura', performer: 'Clinical Microbiology Laboratory', performedAt: t('10/28 14:00'), versions: [
      { at: t('10/28 14:00'), status: 'pending', findings: 'Specimen received.', impression: 'In progress.' },
      { at: t('10/29 18:00'), status: 'preliminary', findings: 'Gram stain: many neutrophils, moderate gram-positive cocci in clusters.', impression: 'Culture in progress.' },
      { at: t('10/31 09:00'), status: 'final', findings: 'Heavy growth Staphylococcus aureus, methicillin-resistant (MRSA). Light mixed skin flora. No anaerobes isolated.', impression: 'MRSA.', measurements: [{ label: 'Organism', value: 'MRSA, heavy growth', abnormal: true }] },
    ] },
    { id: 'rpt-009', category: 'microbiology', display: 'MRSA/MSSA nares screen PCR', orderedById: 'dr-lindqvist', performer: 'Clinical Microbiology Laboratory', performedAt: t('10/28 16:50'), versions: [{ at: t('10/28 18:20'), status: 'final', findings: 'MRSA DNA detected.', impression: 'Positive for MRSA. Contact precautions.', measurements: [{ label: 'MRSA DNA', value: 'Detected', abnormal: true }] }] },
    { id: 'rpt-010', category: 'surgery', display: 'Incision and drainage left foot, partial 4th metatarsal head resection, bone biopsy', orderedById: 'dr-ferreira', performer: 'Dr. Marco Ferreira, Foot and Ankle Surgery', performedAt: t('10/29 08:50'), versions: [{ at: t('10/29 10:20'), status: 'final', findings: 'Plantar incision over the 4th metatarsal head. 2 cm abscess drained with about 8 mL purulent fluid. Soft, discolored 4th metatarsal head resected to bleeding bone. Bone sent for culture and pathology, plus a separate proximal margin. Pulsed lavage 3 L. Wound left open and packed with saline gauze.', impression: 'Drainage of plantar abscess and partial 4th metatarsal head resection. Wound open, daily packing.', measurements: [{ label: 'Anesthesia', value: 'General with popliteal block', abnormal: false }, { label: 'Estimated blood loss', value: '30 mL', abnormal: false }, { label: 'Wound size', value: '3.4 x 1.8 x 1.6 cm', abnormal: false }, { label: 'Specimens', value: 'Bone culture, bone pathology, proximal margin', abnormal: false }] }] },
    { id: 'rpt-011', category: 'microbiology', display: 'Bone culture, left 4th metatarsal head', orderedById: 'dr-ferreira', performer: 'Clinical Microbiology Laboratory', performedAt: t('10/29 09:40'), versions: [
      { at: t('10/29 10:30'), status: 'pending', findings: 'Specimen received.', impression: 'In progress.' },
      { at: t('10/31 08:00'), status: 'final', findings: 'Staphylococcus aureus, methicillin-resistant (MRSA). Susceptibilities as in blood culture.', impression: 'MRSA osteomyelitis.', measurements: [{ label: 'Organism', value: 'MRSA', abnormal: true }] },
    ] },
    { id: 'rpt-012', category: 'pathology', display: 'Surgical pathology — left 4th metatarsal head', orderedById: 'dr-ferreira', performer: 'Anatomic Pathology', performedAt: t('10/29 09:40'), versions: [
      { at: t('10/29 10:30'), status: 'pending', findings: 'Specimen received; decalcification in progress.', impression: 'Pending.' },
      { at: t('11/1 14:00'), status: 'final', findings: 'Bone with marrow fibrosis, neutrophilic infiltrate and necrotic bone fragments.', impression: 'Acute and chronic osteomyelitis.' },
    ] },
    { id: 'rpt-013', category: 'pathology', display: 'Surgical pathology — proximal bone margin, left 4th metatarsal', orderedById: 'dr-ferreira', performer: 'Anatomic Pathology', performedAt: t('10/29 09:45'), versions: [
      { at: t('10/29 10:30'), status: 'pending', findings: 'Specimen received; decalcification in progress.', impression: 'Pending.' },
      { at: t('11/2 14:00'), status: 'final', findings: 'Proximal margin bone with patchy neutrophilic infiltrate in marrow spaces and focal bone necrosis.', impression: 'Residual acute osteomyelitis at the proximal margin.' },
    ] },
    { id: 'rpt-014', category: 'microbiology', display: 'Blood cultures x2, repeat', orderedById: 'dr-haddad', performer: 'Clinical Microbiology Laboratory', performedAt: t('10/30 05:15'), versions: [
      { at: t('10/30 05:15'), status: 'pending', findings: 'No growth to date.', impression: 'In progress.' },
      { at: t('10/31 06:00'), status: 'preliminary', findings: 'No growth at 24 hours, both sets.', impression: 'No growth to date.' },
      { at: t('11/1 06:00'), status: 'preliminary', findings: 'No growth at 48 hours, both sets.', impression: 'No growth to date.' },
      { at: t('11/2 06:00'), status: 'final', findings: 'No growth at 72 hours, both sets. Final per bacteremia clearance protocol.', impression: 'Negative. Bacteremia cleared.' },
    ] },
    { id: 'rpt-015', category: 'cardiology', display: 'Echocardiogram, transthoracic', orderedById: 'dr-haddad', performer: 'Dr. Ines Romero, Cardiology', performedAt: t('10/30 10:30'), versions: [{ at: t('10/30 13:30'), status: 'final', findings: 'Normal left ventricular size and function, EF 60%. Normal valves without vegetation or significant regurgitation. No pericardial effusion. Mild left ventricular hypertrophy.', impression: 'No echocardiographic evidence of endocarditis. EF 60%.', measurements: [{ label: 'EF', value: '60%', abnormal: false }, { label: 'Vegetation', value: 'None seen', abnormal: false }] }] },
    { id: 'rpt-016', category: 'procedure', display: 'PICC placement, right basilic, single lumen', orderedById: 'dr-lindqvist', performer: 'Megan Shaw, RN, VA-BC, Vascular Access Team', performedAt: t('11/2 07:15'), versions: [{ at: t('11/2 07:45'), status: 'final', findings: 'Consent signed. Ultrasound-guided right basilic access, 1 attempt. 4 Fr single-lumen power PICC, trimmed to 46 cm, external length 0 cm. ECG tip confirmation; chest X-ray ordered. Arm circumference 32 cm. Securement device and CHG dressing applied.', impression: 'Uncomplicated PICC placement. OK to use after tip confirmation.', measurements: [{ label: 'Catheter', value: '4 Fr single lumen', abnormal: false }, { label: 'Length', value: '46 cm', abnormal: false }, { label: 'Arm circumference', value: '32 cm', abnormal: false }] }] },
    { id: 'rpt-017', category: 'imaging', display: 'XR chest, 1 view (PICC tip confirmation)', orderedById: 'dr-lindqvist', performer: 'Dr. Grace Liu, Radiology', performedAt: t('11/2 07:50'), versions: [{ at: t('11/2 08:05'), status: 'final', findings: 'Right arm PICC with tip at the cavoatrial junction. Lungs clear. No pneumothorax.', impression: 'PICC tip at cavoatrial junction. OK to use.' }] },
  ],

  intakeOutput: [
    ...io('10/28 15:10', { 'IV Piggyback': 1000 }, who, next),
    ...io('10/28 16:30', { 'IV Piggyback': 400 }, who, next),
    ...io('10/28 18:30', { PO: 480, Urine: 450 }, who, next),
    ...io('10/28 23:00', { PO: 240, Urine: 400 }, who, next),
    ...io('10/29 05:00', { IV: 1000, 'IV Piggyback': 450, Urine: 600 }, who, next),
    ...io('10/29 10:15', { 'IV (intra-operative)': 800, 'Estimated blood loss': 30 }, () => 'nurse-pacu', next),
    ...io('10/29 13:00', { PO: 240, Urine: 350 }, who, next),
    ...io('10/29 18:00', { IV: 600, 'IV Piggyback': 450, PO: 480, Urine: 500 }, who, next),
    ...io('10/30 06:00', { 'IV Piggyback': 450, PO: 480, Urine: 900 }, who, next),
    ...io('10/30 18:00', { 'IV Piggyback': 450, PO: 1200, Urine: 1100 }, who, next),
    ...io('10/31 06:00', { 'IV Piggyback': 300, PO: 600, Urine: 850 }, who, next),
    ...io('10/31 13:00', { 'IV Piggyback': 300, PO: 720, Urine: 600 }, who, next),
    ...io('10/31 18:00', { PO: 480, Urine: 550 }, who, next),
    ...io('11/1 06:00', { 'IV Piggyback': 300, PO: 480, Urine: 900 }, who, next),
    ...io('11/1 18:00', { 'IV Piggyback': 300, PO: 1440, Urine: 1300 }, who, next),
    ...io('11/2 06:00', { 'IV Piggyback': 300, PO: 360, Urine: 800 }, who, next),
    ...io('11/2 18:00', { 'IV Piggyback': 100, PO: 1560, Urine: 1350 }, who, next),
    ...io('11/3 06:00', { PO: 480, Urine: 850 }, who, next),
    ...io('11/3 13:00', { 'IV Piggyback': 100, PO: 840, Urine: 700 }, who, next),
    ...io('11/3 18:00', { PO: 600, Urine: 600 }, who, next),
    ...io('11/4 06:00', { PO: 480, Urine: 800 }, who, next),
    ...io('11/4 18:00', { 'IV Piggyback': 100, PO: 1680, Urine: 1400 }, who, next),
    ...io('11/5 06:00', { PO: 480, Urine: 850 }, who, next),
    ...io('11/5 09:30', { 'IV Piggyback': 100, PO: 360 }, who, next),
  ],

  assessments: [
    ...assess('10/28 13:30', { Neurological: 'Alert, oriented x3', Skin: '!Left forefoot and midfoot red, warm, swollen to midfoot; foul plantar drainage; redness border marked at 13:30', Wound: '!Plantar ulcer under 4th metatarsal head, 1.2 cm, draining purulent fluid', 'Peripheral Pulses': 'DP and PT palpable both feet', 'Pain Location': 'Left foot' }, who, next),
    // Arrival on 4 West
    ...assess('10/28 19:00', {
      Neurological: 'Alert, oriented x3', 'Level of Consciousness': 'Alert', Orientation: 'Person, place, time', Speech: 'Clear',
      Cardiac: '!Tachycardic 98, regular', 'Capillary Refill': '< 3 seconds', 'Peripheral Pulses': 'DP and PT palpable bilaterally',
      Respiratory: 'Clear, unlabored on room air', 'O2 Device': 'Room air',
      Gastrointestinal: 'Abdomen soft; thirsty; eating dinner before NPO at midnight', 'Last BM': '10/27',
      Genitourinary: 'Voiding; polyuria per patient',
      Skin: '!Left foot redness to midfoot, warm, edematous; marked border intact; both heels intact; dry skin both feet', Wound: '!Plantar ulcer 1.2 cm with foul purulent drainage; dry gauze dressing changed', 'Skin Integrity': '!Open plantar wound left foot',
      Mobility: '!Non-weight-bearing left foot; independent bed mobility; bed to chair with standby assist', 'Assistive Device': 'Wheelchair for transport', 'Offloading': 'Left leg elevated on 2 pillows, heel floated',
      'Neurovascular Check': '!Baseline numbness both feet to midfoot (neuropathy); left foot warm, pulses palpable',
      Pain: '!6/10 left foot, throbbing', 'Pain Location': 'Left plantar forefoot', 'Pain Quality': 'Throbbing, burning', 'Pain Intervention(s)': 'Oxycodone 5 mg, elevation',
      'Fall risk (Morse)': '!45 — high risk (IV, NWB, neuropathy)', 'Skin risk (Braden)': '19 — no risk', 'Contact Precautions': 'Gown and gloves; sign on door; dedicated stethoscope and BP cuff', 'Fall Precautions': 'Call light in reach, urinal at bedside, non-skid sock right foot',
      Psychosocial: 'Anxious about missing work and about amputation (mother had BKA); wife at bedside',
      'Primary Learner': 'Patient and wife Denise', 'Readiness to Learn': 'Motivated; tired and febrile tonight', 'Barriers to Learning': 'None identified; wife available evenings only', 'Preferred Learning Method': 'Hands-on demonstration, video',
    }, who, next),
    ...assess('10/28 20:10', { Pain: '4/10 after oxycodone', 'Response to Interventions': 'Pain 6 → 4' }, who, next),
    ...assess('10/29 06:30', { Neurological: 'Alert, oriented x3', Cardiac: 'Regular, HR 90', Skin: '!Redness unchanged at marked border', Wound: '!Moderate purulent drainage on dressing', 'Contact Precautions': 'Maintained', 'Hours Slept': '5', Psychosocial: '!Upset after hearing blood cultures are positive; questions answered' }, who, next),
    ...assess('10/29 07:30', { Education: 'Pre-op teaching and contact precautions — patient; verbalized understanding' }, who, next),
    ...assess('10/29 12:30', {
      Neurological: 'Alert, oriented x3, drowsy after anesthesia', Respiratory: 'Clear, room air', Gastrointestinal: '!Nausea after PACU; ondansetron given',
      Wound: 'Post-op: bulky dressing left foot, small serosanguinous drainage on outer layer', 'Neurovascular Check': 'Left toes warm, cap refill < 3 s; numbness at baseline (block resolving)', Offloading: 'Left leg elevated, heel floated',
      Pain: '!6/10 as popliteal block wears off', 'Fall risk (Morse)': '!55 — high risk (post-op)', 'Contact Precautions': 'Maintained',
    }, who, next),
    ...assess('10/29 20:30', { Neurological: 'Alert, oriented x3', Cardiac: '!HR 96; T 100.6', Wound: 'Dressing clean and dry, small strike-through', Pain: '!5/10', 'Contact Precautions': 'Maintained', Psychosocial: 'Calmer; wife visited 18:00–20:00' }, who, next),
    ...assess('10/30 08:30', {
      Neurological: 'Alert, oriented x3', Cardiac: 'Regular, HR 84', Respiratory: 'Clear, room air', Gastrointestinal: 'Good appetite; no BM since 10/27', 'Last BM': '!10/27',
      Skin: 'Redness receding 2 cm inside marked border; heels intact', Wound: 'First packing change with wound nurse: 3.2 x 1.8 x 1.5 cm, red granulating base 60%, small serosanguinous, no odor, packed with saline gauze',
      Mobility: '!Non-weight-bearing; up to chair with standby assist', Offloading: 'Elevated, heel floated', Pain: '!5/10 before dressing change, premedicated',
      'Fall risk (Morse)': '!45 — high risk', 'Contact Precautions': 'Maintained', '% Meal Eaten': '100% breakfast', 'Diet Tolerance': 'Good',
    }, () => 'nurse-a', next),
    ...assess('10/30 11:30', { Education: 'Wound packing — patient observed wound nurse; wife to learn in the evenings' }, () => 'nurse-wound', next),
    ...assess('10/30 20:30', { Cardiac: 'Regular', Wound: 'Dressing clean, dry', Pain: '3/10', 'Contact Precautions': 'Maintained', Psychosocial: 'Relieved echo showed no heart infection' }, who, next),
    ...assess('10/31 08:30', {
      Neurological: 'Alert, oriented x3', Cardiac: 'Regular, HR 78', Respiratory: 'Clear', Gastrointestinal: '!No BM since 10/27; polyethylene glycol given', 'Last BM': '!10/27',
      Skin: 'Redness receded well inside marked line; heels intact', Wound: '3.2 x 1.8 x 1.4 cm, 70% granulation, small serosanguinous, no odor; packed by wound nurse',
      Mobility: 'Heel weight-bearing in post-op shoe with crutches; independent 150 ft with PT', 'Ambulation Distance (ft)': '150', 'Assistance Level': 'Independent', 'Assistive Device': 'Crutches, post-op offloading shoe', Offloading: 'Post-op shoe; heel weight-bearing only',
      Pain: '3/10', 'Fall risk (Morse)': '!45 — high risk', 'Contact Precautions': 'Maintained', '% Meal Eaten': '100% breakfast',
    }, who, next),
    ...assess('10/31 10:30', { Education: '!Insulin pen technique and hypoglycemia — patient; return demonstration of pen, needs practice with dose dial (diabetes educator)', Method: 'Demonstration, pen trainer, handout' }, () => 'nurse-dm', next),
    ...assess('10/31 11:30', { Education: 'Crutch walking, heel weight-bearing, stairs — patient; return demonstration correct (PT)' }, () => 'pt-a', next),
    ...assess('10/31 20:30', { Wound: 'Dressing clean, dry', Pain: '!4/10, acetaminophen given', 'Contact Precautions': 'Maintained', 'Last BM': '10/31' }, who, next),
    ...assess('11/1 08:30', { Neurological: 'Alert, oriented x3', Cardiac: 'Regular', Wound: '3.1 x 1.7 x 1.3 cm, 75% granulation, scant drainage', Mobility: 'Independent with crutches', Offloading: 'Post-op offloading shoe dispensed by podiatry 10:30', Pain: '3/10', 'Contact Precautions': 'Maintained' }, who, next),
    ...assess('11/1 13:00', { Education: 'Foot care and daily foot checks — patient; verbalized understanding (diabetes educator)' }, () => 'nurse-dm', next),
    ...assess('11/2 08:30', { Neurological: 'Alert, oriented x3', Cardiac: 'Regular', Wound: '3.0 x 1.6 x 1.2 cm, 80% granulation, scant serosanguinous', 'PICC Site': 'Right upper arm: no bleeding, CHG dressing clean, dry, intact; arm circumference 32 cm', Pain: '2/10', 'Contact Precautions': 'Maintained', Psychosocial: '!Worried about being off work 6 weeks; employer letter requested' }, who, next),
    ...assess('11/2 17:30', { Education: '!PICC care and daptomycin — patient and wife; overview video, written handout; hands-on to start 11/3', 'Learner Response': 'Wife asked about showering and work hours' }, who, next),
    ...assess('11/3 08:30', { Neurological: 'Alert, oriented x3', Wound: '2.9 x 1.6 x 1.1 cm, 80% granulation, scant drainage, edges attached', 'PICC Site': 'Clean, dry, intact; no redness or swelling', Mobility: 'Independent with crutches, stairs passed 10/31', Pain: '2/10', 'Contact Precautions': 'Maintained' }, who, next),
    ...assess('11/3 11:00', { Education: '!Wound packing — patient performed with wound nurse coaching; wife session planned this evening' }, () => 'nurse-wound', next),
    ...assess('11/3 18:30', { Education: '!PICC flush and daptomycin dose — wife Denise; watched demonstration, flushed with coaching; needs dressing change practice' }, who, next),
    ...assess('11/4 08:30', { Wound: '2.8 x 1.5 x 1.0 cm, 85% granulation, scant drainage', 'PICC Site': 'Clean, dry, intact', Pain: '2/10', 'Contact Precautions': 'Maintained' }, who, next),
    ...assess('11/4 10:00', { Education: 'Insulin and glucose monitoring — patient; teach-back complete, return demonstration correct (diabetes educator)', 'Teach-back': 'Patient stated hypoglycemia signs and 15-15 rule' }, () => 'nurse-dm', next),
    ...assess('11/4 15:30', { Education: 'PICC care and daily daptomycin dose — patient; return demonstration correct (home infusion nurse)', 'Teach-back': 'Patient flushed, connected and ran dose correctly' }, who, next),
    ...assess('11/4 19:00', { Education: '!Wound packing — wife; watched, return demonstration pending (out of time)' }, who, next),
    ...assess('11/5 08:15', { Neurological: 'Alert, oriented x3', Cardiac: 'Regular', Wound: '2.8 x 1.5 x 1.0 cm, 85% granulation; packed', 'PICC Site': 'Clean, dry, intact; flushed and capped 09:55', Mobility: 'Independent with crutches', Pain: '2/10', 'Contact Precautions': 'Maintained', Psychosocial: 'Ready to go home; wife arriving 13:30' }, who, next),
  ],

  ldas: [
    { id: 'lda-001', type: 'Peripheral IV', site: 'Right forearm', detail: '20 gauge, placed in ED', placedAt: t('10/28 13:35'), removedAt: t('11/5 09:55'), assessments: [
      { recordedAt: t('10/28 19:00'), finding: 'Patent, site WNL, LR infusing', performerId: 'nurse-a' },
      { recordedAt: t('10/30 08:30'), finding: 'Patent, site WNL', performerId: 'nurse-a' },
      { recordedAt: t('11/2 08:30'), finding: 'Saline locked, site WNL', performerId: 'nurse-a' },
      { recordedAt: t('11/5 09:55'), finding: 'Removed for discharge, catheter intact', performerId: 'nurse-a' },
    ] },
    { id: 'lda-002', type: 'Peripheral IV', site: 'Left antecubital', detail: '18 gauge, placed in ED', placedAt: t('10/28 14:00'), removedAt: t('11/2 09:00'), assessments: [
      { recordedAt: t('10/28 19:00'), finding: 'Patent, antibiotics infusing', performerId: 'nurse-a' },
      { recordedAt: t('10/31 08:30'), finding: 'Patent, site WNL', performerId: 'nurse-a' },
      { recordedAt: t('11/2 09:00'), finding: 'Removed after PICC placement, catheter intact', performerId: 'nurse-a' },
    ] },
    { id: 'lda-003', type: 'Surgical wound (open, packed)', site: 'Left plantar forefoot', detail: 'Incision and drainage with partial 4th metatarsal head resection; moist-to-dry saline packing daily', placedAt: t('10/29 09:30'), assessments: [
      { recordedAt: t('10/29 12:30'), finding: 'Bulky post-op dressing, small serosanguinous strike-through', performerId: 'nurse-a' },
      { recordedAt: t('10/30 09:45'), finding: '3.2 x 1.8 x 1.5 cm; red granulating base 60%; small serosanguinous; no odor', performerId: 'nurse-wound' },
      { recordedAt: t('10/31 09:45'), finding: '3.2 x 1.8 x 1.4 cm; 70% granulation; redness receded inside marked line', performerId: 'nurse-wound' },
      { recordedAt: t('11/1 09:45'), finding: '3.1 x 1.7 x 1.3 cm; 75% granulation; scant drainage', performerId: 'nurse-a' },
      { recordedAt: t('11/2 09:45'), finding: '3.0 x 1.6 x 1.2 cm; 80% granulation', performerId: 'nurse-wound' },
      { recordedAt: t('11/3 09:45'), finding: '2.9 x 1.6 x 1.1 cm; edges attached; patient packed with coaching', performerId: 'nurse-wound' },
      { recordedAt: t('11/4 09:45'), finding: '2.8 x 1.5 x 1.0 cm; 85% granulation', performerId: 'nurse-a' },
      { recordedAt: t('11/5 08:15'), finding: '2.8 x 1.5 x 1.0 cm; packed for discharge', performerId: 'nurse-a' },
    ] },
    { id: 'lda-004', type: 'PICC', site: 'Right basilic vein', detail: '4 Fr single-lumen power PICC, 46 cm, external 0 cm; tip at cavoatrial junction', placedAt: t('11/2 07:15'), assessments: [
      { recordedAt: t('11/2 08:20'), finding: 'Tip confirmed on chest X-ray; flushes and blood return; CHG dressing clean, dry, intact; arm 32 cm', performerId: 'nurse-a' },
      { recordedAt: t('11/2 20:30'), finding: 'Mild soreness at site, no redness or swelling', performerId: 'nurse-c' },
      { recordedAt: t('11/3 08:30'), finding: 'Clean, dry, intact; arm 32 cm', performerId: 'nurse-a' },
      { recordedAt: t('11/4 08:30'), finding: 'Clean, dry, intact; dressing due 11/9 (weekly)', performerId: 'nurse-a' },
      { recordedAt: t('11/5 09:55'), finding: 'Flushed with blood return and capped for discharge', performerId: 'nurse-a' },
    ] },
  ],

  documents: [
    { id: 'doc-001', kind: 'media', display: 'Insurance card — Lakeshore Health PPO', type: 'Insurance card', status: 'Scanned', signedBy: null, detail: 'Front and back', createdAt: t('10/28 13:30') },
    { id: 'doc-002', kind: 'consent', display: 'Consent to treat and contact precautions acknowledgment', type: 'Consent to treat', status: 'Signed', signedBy: 'Carl Davis', detail: '', createdAt: t('10/28 13:30') },
    { id: 'doc-003', kind: 'consent', display: 'Surgical consent — incision and drainage, partial metatarsal resection, bone biopsy', type: 'Surgical consent', status: 'Signed', signedBy: 'Carl Davis', detail: 'Risks including further surgery and amputation discussed by Dr. Ferreira', createdAt: t('10/28 20:10') },
    { id: 'doc-004', kind: 'consent', display: 'Anesthesia consent — general with popliteal block', type: 'Anesthesia consent', status: 'Signed', signedBy: 'Carl Davis', detail: 'Dr. Whitaker', createdAt: t('10/29 07:40') },
    { id: 'doc-005', kind: 'media', display: 'Wound photo — left plantar foot, post-op day 1', type: 'Clinical photo', status: 'Scanned', signedBy: null, detail: 'With ruler; wound nurse', createdAt: t('10/30 09:50') },
    { id: 'doc-006', kind: 'consent', display: 'PICC placement consent', type: 'Procedure consent', status: 'Signed', signedBy: 'Carl Davis', detail: 'Vascular access team', createdAt: t('11/2 06:55') },
    { id: 'doc-007', kind: 'media', display: 'Prior authorization approval — home infusion daptomycin', type: 'Insurance authorization', status: 'Received', signedBy: null, detail: 'Lakeshore Health PPO, approved through 12/10/2026', createdAt: t('11/4 11:30') },
    { id: 'doc-008', kind: 'media', display: 'Home infusion pharmacy intake and delivery confirmation', type: 'Outside record', status: 'Received', signedBy: null, detail: 'Delivery Thu 11/5 15:00 to home', createdAt: t('11/4 16:00') },
  ],

  episodes: [
    { id: 'epi-001', display: 'Hospital admission — left diabetic foot osteomyelitis', type: 'Hospital admission', providerId: 'dr-lindqvist', startedAt: t('10/28 16:45') },
    { id: 'epi-002', display: 'Type 2 diabetes', type: 'Chronic disease management', providerId: 'external', startedAt: t('03/01/2012') },
    { id: 'epi-003', display: 'Left great toe ulcer', type: 'Wound care', providerId: 'dr-ferreira', startedAt: t('05/20/2024'), endedAt: t('09/10/2024') },
    { id: 'epi-004', display: 'Outpatient parenteral antibiotic therapy (OPAT) — daptomycin through 12/10', type: 'Infusion therapy', providerId: 'dr-haddad', startedAt: t('11/2 15:30') },
  ],

  bookmarks: [
    { id: 'bkm-001', label: 'Blood cultures 2/2 GPC in clusters — critical value', source: 'Labs', note: 'Called to Dr. Lindqvist 06:30; ID consulted', createdById: 'nurse-c', createdAt: t('10/29 06:45') },
    { id: 'bkm-002', label: 'Proximal margin: residual osteomyelitis → 6 weeks daptomycin to 12/10', source: 'Labs', note: 'Drives home infusion plan', createdById: 'dr-haddad', createdAt: t('11/2 15:00') },
  ],

  notes: [
    { id: 'note-001', authorId: 'dr-nakamura', type: 'ED provider note', service: 'Emergency Medicine', status: 'signed', createdAt: t('10/28 15:40'), text: `EMERGENCY DEPARTMENT PROVIDER NOTE
CHIEF COMPLAINT: Left foot redness, swelling and drainage; fever.
HISTORY OF PRESENT ILLNESS: 61-year-old man with type 2 diabetes (on insulin), neuropathy, HTN and a healed left great toe ulcer in 2024. Four days of worsening left foot redness and swelling with foul drainage from a sore under the ball of his foot. Fever and chills since yesterday. Seen at urgent care 10/23 and started on cephalexin; no improvement after 5 days. Sugars running 250–350 at home.
EXAM: T 101.4, HR 112, BP 138/80, RR 20, SpO2 96%. Left forefoot erythema extending to the midfoot (border marked), warmth, fluctuance under the 4th metatarsal head with a 1.2 cm draining ulcer and foul odor. Probes deep. DP/PT palpable. Decreased sensation both feet to midfoot.
ED COURSE: Blood cultures x2 drawn before antibiotics. Lactate 2.4 → 1 L LR → 1.6. WBC 17.8, glucose 342, CRP 142, ESR 78, A1c 10.2%. Vancomycin 2 g and piperacillin-tazobactam 4.5 g started. X-ray: subtle 4th metatarsal head lucency. MRI ordered.
ASSESSMENT/PLAN: Diabetic foot infection with probable abscess and osteomyelitis, meeting sepsis criteria, improving after fluids. Admit to Hospital Medicine (Dr. Lindqvist). Foot and ankle surgery and ID consults. Contact precautions.` },
    { id: 'note-002', authorId: 'dr-lindqvist', type: 'H&P', service: 'Hospital Medicine', status: 'signed', createdAt: t('10/28 18:00'), text: `HOSPITAL MEDICINE HISTORY AND PHYSICAL
CHIEF COMPLAINT: Left foot infection with fever.
HISTORY OF PRESENT ILLNESS: As per ED note. Failed 5 days of oral cephalexin. Denies chest pain, dyspnea, urinary symptoms. Reports missing evening insulin about once a week and checking sugars only twice a week.
PAST MEDICAL HISTORY: T2DM x 14 years (A1c 10.2%), peripheral neuropathy, HTN, hyperlipidemia, obesity (BMI 32.8), healed left great toe ulcer 2024.
MEDICATIONS: Glargine 45 units nightly, metformin 1,000 mg BID, lisinopril 10 mg, atorvastatin 40 mg, gabapentin 300 mg TID, cephalexin since 10/23.
ALLERGIES: Sulfonamide antibiotics (rash).
SOCIAL HISTORY: Married, warehouse supervisor, former smoker (quit 2019), 2–3 beers on weekends.
EXAM: T 100.2, HR 98, BP 142/84. Left foot as described in ED note. MRI preliminary: 2 cm plantar abscess with 4th metatarsal head osteomyelitis.
ASSESSMENT/PLAN:
1. Left diabetic foot abscess with osteomyelitis, sepsis physiology (improving after fluids): vancomycin (pharmacy dosing) and piperacillin-tazobactam; follow blood and wound cultures; Dr. Ferreira to take to OR tomorrow for drainage and bone biopsy; NPO after midnight; non-weight-bearing, elevate.
2. Uncontrolled T2DM, glucose 298–342: glargine 36 units tonight (80% of home dose while NPO and septic), moderate correction AC/HS and 03:00; hold metformin; diabetes educator.
3. HTN: continue lisinopril. 4. Neuropathy: continue gabapentin. 5. HLD: continue atorvastatin.
6. MRSA nares positive: contact precautions, private room.
7. VTE: heparin SC. Code status: full code.` },
    { id: 'note-003', authorId: 'dr-ferreira', type: 'Consult', service: 'Foot and Ankle Surgery', status: 'signed', createdAt: t('10/28 19:30'), text: `FOOT AND ANKLE SURGERY CONSULT
REASON: Left plantar abscess with osteomyelitis.
EXAM: Erythema to midfoot, fluctuance under 4th metatarsal head, 1.2 cm ulcer probing to bone, purulent foul drainage. Palpable pedal pulses, ABI 1.10 left. Protective sensation absent.
IMAGING: MRI 2.1 cm plantar abscess, 4th metatarsal head osteomyelitis.
ASSESSMENT: Moderate-to-severe diabetic foot infection with abscess and osteomyelitis. Perfusion adequate for healing.
PLAN: OR tomorrow 08:30 for incision and drainage, partial 4th metatarsal head resection, bone culture and pathology with a separate proximal margin. Wound will be left open and packed. NPO after midnight; hold heparin morning dose. Consent signed with patient; discussed that more surgery or partial ray amputation may be needed if margins are positive.` },
    { id: 'note-004', authorId: 'nurse-c', type: 'Nursing note', service: '4 West Med-Surg', status: 'signed', createdAt: t('10/28 21:15'), text: `NURSING ADMISSION NOTE
Arrived from ED at 18:40 by wheelchair. Private room 421, contact precautions in place (MRSA nares positive). Wife Denise at bedside until 20:30.
ASSESSMENT: Alert and oriented. T 100.2 → 99.8 after acetaminophen 20:15, HR 98 → 96, BP 142/84, SpO2 96% RA. Left foot red, warm and swollen to midfoot, border marked and unchanged; plantar ulcer with foul purulent drainage, dry dressing changed. Pedal pulses palpable; baseline numbness both feet. Pain 6/10 → 4/10 after oxycodone 5 mg at 19:15.
GLUCOSE: POC 298 at 18:45 (6 units lispro), 276 at 21:00 (3 units). Glargine 36 units given 21:00.
IV: Two peripheral IVs (R forearm 20 g, L AC 18 g). LR at 100 mL/hr. Piperacillin-tazobactam due 20:40 (given), vancomycin due 02:30.
SAFETY: Fall risk 45 (IV, non-weight-bearing, neuropathy); urinal at bedside, call light in reach. Leg elevated, heel floated.
PLAN: NPO after midnight for OR 08:30. Pre-op checklist, CHG bath tonight and in the morning, consent signed. 03:00 glucose check. Admission database in progress.` },

    { id: 'note-005', authorId: 'nurse-c', type: 'Nursing note', service: '4 West Med-Surg', status: 'signed', createdAt: t('10/29 06:40'), text: `NURSING NOTE — CRITICAL VALUE
06:25 microbiology called: blood cultures x2 from 10/28 growing gram-positive cocci in clusters. Read back and verified. Paged Dr. Lindqvist at 06:30; aware, already on vancomycin, ID consult requested to see this morning. Patient informed and updated; anxious, questions answered. T 99.4, HR 90. NPO for OR; pre-op checklist complete except morning CHG bath, done 06:00.` },
    { id: 'note-006', authorId: 'dr-haddad', type: 'Consult', service: 'Infectious Disease', status: 'signed', createdAt: t('10/29 07:30'), text: `INFECTIOUS DISEASE CONSULT
REASON: Diabetic foot osteomyelitis with gram-positive bacteremia.
ASSESSMENT: Left diabetic foot abscess with 4th metatarsal head osteomyelitis and staphylococcal bacteremia (GPC in clusters 2/2, nares MRSA positive, so MRSA likely). Source is the foot.
RECOMMENDATIONS:
- Continue vancomycin, AUC goal 400–600 (pharmacy). Continue piperacillin-tazobactam until wound and bone cultures exclude gram-negatives.
- Source control in OR today; please send bone for culture and pathology including a proximal margin.
- Repeat blood cultures x2 tomorrow AM, and every 48 h until negative.
- Transthoracic echo for MRSA bacteremia.
- Expect at least 4–6 weeks of IV therapy depending on margin pathology; plan PICC once cultures are negative 48 h. Daptomycin is a good once-daily home option.
- Avoid sulfonamides (allergy).` },
    { id: 'note-007', authorId: 'pharm-a', type: 'Pharmacy note', service: 'Inpatient Pharmacy', status: 'signed', createdAt: t('10/29 10:00'), text: `PHARMACY NOTE — VANCOMYCIN DOSING
Weight 104 kg, Cr 0.9, estimated CrCl 120 mL/min. Loading dose 2,000 mg given in ED 10/28 14:30. Maintenance 1,500 mg IV q12h started 10/29 02:30, AUC goal 400–600. Level before the 4th dose (10/30 13:30). Monitoring Cr daily. Pharmacy will adjust.` },
    { id: 'note-008', authorId: 'dr-ferreira', type: 'Op note', service: 'Foot and Ankle Surgery', status: 'signed', createdAt: t('10/29 10:25'), text: `OPERATIVE NOTE
PROCEDURE: Incision and drainage left foot plantar abscess; partial 4th metatarsal head resection; bone biopsy.
SURGEON: Dr. Marco Ferreira. ANESTHESIA: General with popliteal block (Dr. Whitaker).
FINDINGS: 2 cm plantar abscess, about 8 mL pus. 4th metatarsal head soft and discolored; resected to bleeding bone. Specimens: bone culture, bone pathology, separate proximal margin. Pulsed lavage 3 L. Wound 3.4 x 1.8 x 1.6 cm left open, packed with saline gauze.
EBL: 30 mL. COMPLICATIONS: None.
PLAN: Daily moist-to-dry saline packing (wound nurse to start POD 1). Heel weight-bearing in post-op shoe with crutches once PT clears. Continue IV antibiotics per ID. Follow bone culture and margin pathology. Resume diet and heparin tonight.` },
    { id: 'note-009', authorId: 'nurse-pacu', type: 'Handoff note', service: 'PACU', status: 'signed', createdAt: t('10/29 12:05'), text: `PACU TO 4 WEST HANDOFF (SBAR)
SITUATION: 61 M after left foot I&D and partial 4th metatarsal head resection under general with popliteal block. Returning to 421, contact precautions (MRSA).
BACKGROUND: T2DM (A1c 10.2), neuropathy, MRSA bacteremia on vancomycin and pip-tazo.
ASSESSMENT: Awake, oriented. HR 86, BP 130/76, SpO2 97% RA. Pain 3/10, block still working. Bulky dressing, small serosanguinous strike-through. Mild nausea. POC glucose 246 at 12:30. LR at 100 mL/hr.
RECOMMENDATION: Block wears off in 6–12 h; stay ahead of pain. Gabapentin was due 14:00. Next pip-tazo 14:40, vancomycin 14:30. Diet as tolerated. Keep leg elevated.` },
    { id: 'note-010', authorId: 'dr-lindqvist', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('10/29 15:00'), text: `HOSPITAL MEDICINE PROGRESS NOTE
Post-op day 0. Tolerated surgery. Blood cultures with GPC in clusters 2/2. ID following.
VITALS: T 99.8, HR 92, BP 134/78. Glucose 214–246.
PLAN: Continue vancomycin and pip-tazo pending speciation. Repeat blood cultures and TTE ordered by ID. Glucose still high: glargine 36 tonight, plan to increase and add mealtime insulin once eating reliably. Stop maintenance fluids tonight. Heel weight-bearing in post-op shoe per podiatry; PT consult.` },
    { id: 'note-011', authorId: 'dr-ferreira', type: 'Progress note', service: 'Foot and Ankle Surgery', status: 'signed', createdAt: t('10/30 08:00'), text: `FOOT AND ANKLE SURGERY PROGRESS NOTE, POD 1
Wound inspected with wound nurse: 3.2 x 1.8 x 1.5 cm, healthy granulation starting, small serosanguinous drainage, no purulence or odor. Cellulitis receding inside the marked border.
PLAN: Daily saline moist-to-dry packing. Heel weight-bearing in post-op shoe with crutches. Offloading shoe to be dispensed. Await bone culture and margin pathology.` },
    { id: 'note-012', authorId: 'dr-lindqvist', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('10/30 10:00'), text: `HOSPITAL MEDICINE PROGRESS NOTE
Tmax 100.6 last evening, afebrile since early morning. HR 84. WBC 13.6 (from 17.8). CRP 118. Repeat blood cultures drawn 05:15.
GLUCOSE: 188–226 on glargine 36 plus correction.
PLAN: Increase glargine to 40 units; add lispro 8 units with meals plus correction. Diabetes educator to start teaching. Vancomycin level today. TTE this morning. Awaiting ID on stopping pip-tazo once cultures are speciated.` },
    { id: 'note-013', authorId: 'nurse-wound', type: 'Wound care note', service: 'Wound, Ostomy and Continence', status: 'signed', createdAt: t('10/30 11:30'), text: `WOUND CARE NURSE NOTE
WOUND: Left plantar forefoot, surgical, open. 3.2 x 1.8 x 1.5 cm. Base 60% red granulation, 40% pale pink; small serosanguinous drainage; no odor; edges open, periwound skin dry with callus.
CARE: Cleansed with saline, packed loosely with saline-moistened gauze, covered with dry gauze and ABD pad, secured with rolled gauze. Premedicated with oxycodone 30 minutes before; tolerated well.
TEACHING: Patient watched; will start hands-on 11/1. Wife works days; evening session with night nurse to be arranged.
PHOTO: Taken with ruler, scanned to Media.` },
    { id: 'note-014', authorId: 'dr-haddad', type: 'Progress note', service: 'Infectious Disease', status: 'signed', createdAt: t('10/30 14:00'), text: `INFECTIOUS DISEASE PROGRESS NOTE
Afebrile since this morning. TTE: no vegetations, EF 60%. Blood and wound cultures: MRSA, no gram-negatives (final susceptibilities this afternoon).
RECOMMENDATIONS: Stop piperacillin-tazobactam. Continue vancomycin. Repeat blood cultures from 10/30 pending; PICC once negative 48 h. Await bone culture and margin pathology to set duration (2–3 weeks if clean margin, 6 weeks if residual osteomyelitis).` },
    { id: 'note-015', authorId: 'pharm-a', type: 'Pharmacy note', service: 'Inpatient Pharmacy', status: 'signed', createdAt: t('10/30 15:00'), text: `PHARMACY NOTE — VANCOMYCIN LEVEL
Trough 22.4 mcg/mL at 13:30 (estimated AUC 680, above goal). Cr stable 0.9. Held the 14:30 dose. New regimen: 1,250 mg IV q12h starting 10/31 02:30. Repeat level 11/1 before the 14:30 dose.` },
    { id: 'note-016', authorId: 'dr-lindqvist', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('10/31 09:30'), text: `HOSPITAL MEDICINE PROGRESS NOTE, HOSPITAL DAY 4 (POD 2)
SUBJECTIVE: Feels much better. Pain 3/10, using oxycodone 1–2 times a day, mostly before dressing changes. No BM since 10/27.
OBJECTIVE: Afebrile since 10/30 AM. HR 78, BP 128/76. WBC 9.1, Hgb 11.8, Cr 0.9, CRP 61 (from 142), ESR 64. Glucose 140–220. Bone culture final: MRSA.
ASSESSMENT/PLAN:
1. MRSA osteomyelitis with bacteremia, source controlled: vancomycin (re-dosed for high level). Repeat blood cultures no growth at 24 h. PICC once negative 48 h (target 11/2). Baseline CK before daptomycin. Duration per margin pathology.
2. T2DM: improving on glargine 40 plus lispro 8 with meals. Stop 03:00 checks.
3. Constipation: polyethylene glycol.
4. Disposition: likely home with wife and home IV antibiotics. Case management consult today. Expected discharge depends on the antibiotic plan.` },
    { id: 'note-017', authorId: 'nurse-dm', type: 'Diabetes education note', service: 'Diabetes Education', status: 'signed', createdAt: t('10/31 10:30'), text: `DIABETES EDUCATION NOTE
A1c 10.2%. Patient reports missing evening glargine about once a week and checking sugars twice a week. Has a glucometer at home (old, strips expired).
TAUGHT: Basal-bolus concept, insulin pen technique with trainer (needs practice dialing dose), hypoglycemia signs and the 15-15 rule, sick-day rules, checking before meals and at bedtime, rotating injection sites.
PLAN: Daily sessions; new glucometer and supplies needed at discharge; endocrinology referral recommended. Wife to attend an evening session.` },
    { id: 'note-018', authorId: 'pt-a', type: 'Therapy note', service: 'Physical Therapy', status: 'signed', createdAt: t('10/31 11:30'), text: `PHYSICAL THERAPY EVALUATION
Crutches fitted. Heel weight-bearing left in post-op shoe. Walked 150 ft independently with crutches, swing-to then swing-through pattern. Stairs: 4 steps with rail and crutch, independent after instruction. Home has 2 steps to enter.
ASSESSMENT: Independent; no further PT needs. Recommend crutches and offloading shoe; no outpatient PT needed now.` },
    { id: 'note-019', authorId: 'dr-haddad', type: 'Progress note', service: 'Infectious Disease', status: 'signed', createdAt: t('10/31 12:30'), text: `INFECTIOUS DISEASE PROGRESS NOTE
Clinically improving. Bone culture MRSA. Repeat blood cultures no growth at 24 h.
PLAN: When repeat cultures are negative 48 h, PICC and switch to daptomycin 8 mg/kg (850 mg) IV q24h, convenient for home. Baseline CK before the first dose, then weekly. Hold atorvastatin while on daptomycin (myopathy risk). Duration to be set by margin pathology, expected early next week.` },

    { id: 'note-020', authorId: 'dr-ferreira', type: 'Progress note', service: 'Foot and Ankle Surgery', status: 'signed', createdAt: t('11/1 09:00'), text: `FOOT AND ANKLE SURGERY PROGRESS NOTE, POD 3
Wound 3.1 x 1.7 x 1.3 cm, 75% granulation, scant drainage. Cellulitis resolved. Offloading shoe dispensed today. Heel weight-bearing only for 4–6 weeks. Clinic 11/9.` },
    { id: 'note-021', authorId: 'dr-lindqvist', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('11/1 10:00'), text: `HOSPITAL MEDICINE PROGRESS NOTE
Afebrile 48 h. Repeat cultures no growth at 48 h. CK 142 (baseline). CRP 49. Bone pathology: acute and chronic osteomyelitis. Margin pending.
PLAN: PICC tomorrow AM, then daptomycin. Vitals every 8 hours. Glucose 142–178, continue regimen.` },
    { id: 'note-022', authorId: 'nurse-vat', type: 'Procedure note', service: 'Vascular Access Team', status: 'signed', createdAt: t('11/2 07:50'), text: `PICC INSERTION NOTE
Indication: 6 weeks of IV antibiotics. Consent signed. Time-out done. Right basilic vein, ultrasound guidance, 1 attempt, maximal sterile barrier. 4 Fr single-lumen power PICC trimmed to 46 cm, external length 0 cm. Brisk blood return, flushes easily. ECG tip confirmation; chest X-ray ordered. Arm circumference 32 cm, 10 cm above antecubital. Securement device and CHG dressing; next dressing change 11/9. No complications. Do not use the right arm for BP or blood draws.` },
    { id: 'note-023', authorId: 'dr-lindqvist', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('11/2 10:00'), text: `HOSPITAL MEDICINE PROGRESS NOTE
PICC placed, tip at cavoatrial junction. Repeat blood cultures final negative. Daptomycin dose 1 given 08:30; vancomycin stopped. Atorvastatin held per ID.
Afebrile 4 days, pain 2/10, glucose 120–190.
PLAN: Await margin pathology for duration. Case management working on home infusion. Teaching for patient and wife (PICC, dose, wound packing, insulin).` },
    { id: 'note-024', authorId: 'dr-haddad', type: 'Progress note', service: 'Infectious Disease', status: 'signed', createdAt: t('11/2 15:00'), text: `INFECTIOUS DISEASE PROGRESS NOTE
Proximal bone margin pathology: residual acute osteomyelitis.
PLAN OF CARE:
- Daptomycin 850 mg IV q24h for 6 weeks counted from surgery 10/29: last dose 12/10.
- Weekly labs: CBC with differential, BMP, CK, CRP and ESR, first draw Mon 11/9 by home health; results to ID and PCP.
- Hold atorvastatin while on daptomycin; patient to report muscle pain or weakness.
- ID clinic in 2 weeks. PICC removal after the last dose.
- Avoid sulfonamides.
Will document the final plan of care in the chart before discharge.` },
    { id: 'note-025', authorId: 'cm-a', type: 'Care coordination', service: 'Case Management', status: 'signed', createdAt: t('11/2 15:15'), text: `CASE MANAGEMENT ASSESSMENT
Lives with wife Denise in a one-story home with 2 steps to enter. Wife works days (dental office manager) and can do evening and weekend care; son nearby can help. Patient independent with crutches.
INSURANCE: Lakeshore Health PPO (employer). Home infusion requires prior authorization: submitted today with ID notes and culture data. Usually 2–3 business days.
PLAN: Home with daily IV daptomycin given by the patient after teaching, with home health RN support (first dose at home observed, weekly PICC care and labs). Home infusion pharmacy will deliver drug and PICC supplies before discharge and train. Podiatry 11/9 booked. PCP and endocrinology to arrange. Work excuse letter for 6 weeks.
BARRIERS: Insurance authorization; timing of the first home dose; wife's availability for teaching (evenings).
Discharge checklist started.` },
    { id: 'note-026', authorId: 'dr-lindqvist', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('11/3 09:30'), text: `HOSPITAL MEDICINE PROGRESS NOTE, HOSPITAL DAY 6
Doing well. Daptomycin dose 2 given. Glucose 128–172. CRP 30.
PLAN: Target discharge Thu 11/5 if home infusion authorization comes through and teaching is complete. At discharge: restart metformin 1,000 mg BID (Cr normal), new glargine 40 plus lispro 8 with meals, hold atorvastatin, continue gabapentin and lisinopril, short oxycodone course, avoid NSAIDs. PCP within 2 weeks; endocrinology referral placed.` },
    { id: 'note-027', authorId: 'cm-a', type: 'Care coordination', service: 'Case Management', status: 'signed', createdAt: t('11/3 12:30'), text: `CASE MANAGEMENT UPDATE
Home infusion: prior authorization still pending with insurer; called for status, expected decision 11/4. Home infusion pharmacy ready to deliver within 24 h of approval.
Home health: Northside Home Health accepted; start date depends on the first home dose (likely Fri 11/6).
Podiatry 11/9 scheduled. PCP and endocrinology: referral placed, no appointment yet.
Supplies: glucose supplies prescriptions to be sent; 2-week wound supply not yet arranged (checking DME coverage). PICC supplies come from infusion pharmacy.` },
    { id: 'note-028', authorId: 'nurse-wound', type: 'Wound care note', service: 'Wound, Ostomy and Continence', status: 'signed', createdAt: t('11/3 11:15'), text: `WOUND CARE NURSE NOTE
Wound 2.9 x 1.6 x 1.1 cm, 80% granulation, scant serosanguinous drainage, edges attached. Patient packed the wound himself with coaching, good technique; needed a mirror to see the plantar surface. Recommend wife do packing at home. Evening session with wife planned with night RN; written and video instructions given. Supplies for 2 weeks: saline, 4x4 gauze, ABD pads, rolled gauze, tape.` },

    { id: 'note-029', authorId: 'nurse-c', type: 'Nursing note', service: '4 West Med-Surg', status: 'signed', createdAt: t('11/3 20:30'), text: `NURSING NOTE — EVENING TEACHING
Wife Denise here 18:00–20:00. PICC teaching: watched flush and dose demonstration, flushed with coaching. Needs to practice the dressing change (weekly by home health, but should know how). Wound packing: watched; ran out of time for her return demonstration, will try tomorrow evening. Patient and wife asked about work: letter requested from Dr. Lindqvist.` },
    { id: 'note-030', authorId: 'dr-lindqvist', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('11/4 10:00'), text: `HOSPITAL MEDICINE PROGRESS NOTE
Daptomycin dose 3 given (patient ran it with coaching). Cr 0.8, CK 156. Metformin restarted. Glucose 122–164.
Insurance approved home infusion this morning per case management; delivery set for 11/5 15:00.
PLAN: Discharge tomorrow. Discharge prescriptions pended. ID to sign weekly lab orders.` },
    { id: 'note-031', authorId: 'cm-a', type: 'Care coordination', service: 'Case Management', status: 'signed', createdAt: t('11/4 12:00'), text: `CASE MANAGEMENT UPDATE
Prior authorization APPROVED 11/4 11:30 (through 12/10). Home infusion pharmacy confirmed delivery to home Thu 11/5 at 15:00 (drug, flushes, dressing kits, shower cover). Infusion nurse teaching with patient today 15:00.
Home health first visit Fri 11/6 AM to observe dose 5 at home: confirmed 14:00.
Still open: wound supplies (DME vendor quote pending), PCP and endocrinology appointments, weekly lab order signature (ID), work excuse letter.` },
    { id: 'note-032', authorId: 'pharm-a', type: 'Pharmacy note', service: 'Inpatient Pharmacy', status: 'signed', createdAt: t('11/4 16:15'), text: `PHARMACY NOTE — DISCHARGE MEDICATION REVIEW
NEW: Daptomycin 850 mg IV daily through 12/10 (home infusion). Insulin glargine 40 units nightly (was 45). Insulin lispro 8 units with meals plus correction. Oxycodone 5 mg PRN before dressing changes, #8.
RESTART: Metformin 1,000 mg BID.
HOLD: Atorvastatin while on daptomycin (restart after 12/10 per PCP/ID).
CONTINUE: Lisinopril 10 mg, gabapentin 300 mg TID.
STOPPED: Cephalexin.
AVOID: NSAIDs; sulfonamides (allergy).` },
    { id: 'note-033', authorId: 'nurse-c', type: 'Nursing note', service: '4 West Med-Surg', status: 'signed', createdAt: t('11/5 05:30'), text: `NURSING NOTE — NIGHT SHIFT
Uneventful. Afebrile. Glucose 140 at bedtime; glargine 40 units given. Wife here 18:30–20:00: wound packing practiced on a model but not yet on the actual wound (return demonstration still pending). PICC dressing-change demonstration with wife still pending. Slept well.` },
    { id: 'note-034', authorId: 'dr-lindqvist', type: 'Discharge summary', service: 'Hospital Medicine', status: 'signed', createdAt: t('11/5 09:40'), text: `DISCHARGE SUMMARY
ADMITTED: 10/28/2026. DISCHARGED: 11/05/2026. ATTENDING: Dr. Sofia Lindqvist.
PRINCIPAL DIAGNOSIS: Left diabetic foot abscess with MRSA osteomyelitis of the 4th metatarsal head.
SECONDARY: MRSA bacteremia with sepsis (resolved), uncontrolled T2DM (A1c 10.2%), diabetic neuropathy, HTN, HLD, obesity, MRSA colonization.
HOSPITAL COURSE: Presented with sepsis physiology after failing oral cephalexin. Blood cultures 2/2 MRSA. Incision and drainage with partial 4th metatarsal head resection 10/29 (Dr. Ferreira); bone culture MRSA; proximal margin with residual osteomyelitis. TTE without vegetation. Repeat blood cultures 10/30 negative. Vancomycin, then daptomycin via right basilic PICC from 11/2. Piperacillin-tazobactam stopped 10/30. Afebrile since 10/30; CRP 142 → 22. Insulin regimen intensified.
ID PLAN OF CARE: Daptomycin 850 mg IV q24h through 12/10/2026 (6 weeks from 10/29). Weekly CBC with differential, BMP, CK, CRP/ESR via home health starting 11/9; results to ID and PCP. Hold atorvastatin during therapy. ID clinic in 2 weeks; PICC removal after the last dose. PCP takes over follow-up of labs between ID visits.
CONDITION: Stable. Daptomycin dose 4 given 08:30; next due Fri 11/6 at home.
DISPOSITION: Home with wife; home infusion pharmacy and home health RN.
ACTIVITY: Heel weight-bearing left foot in offloading shoe with crutches. Keep PICC dry; no BP or blood draws in the right arm.
WOUND: Daily moist-to-dry saline packing (wife), podiatry 11/9.
MEDICATIONS: See pharmacy note 11/4: new basal-bolus insulin, restart metformin, hold atorvastatin, daptomycin at home, oxycodone #8. Avoid NSAIDs and sulfonamides.
FOLLOW-UP: Podiatry Dr. Ferreira 11/9 10:15. PCP Dr. Ortega within 2 weeks (BP, statin restart plan, antibiotic labs). Endocrinology referral. ID clinic 2 weeks.
RETURN PRECAUTIONS: Fever, chills, spreading redness or drainage, arm swelling or redness at the PICC, muscle pain or weakness, glucose < 70 or > 300.` },
    { id: 'note-035', authorId: 'nurse-a', type: 'Care plan', service: '4 West Med-Surg', status: 'signed', createdAt: t('11/5 09:58'), text: `NURSING CARE PLAN — DISCHARGE PROGRESS
Discharge order signed 09:40. Daptomycin dose 4 given 08:30. PICC flushed and capped, peripheral IV removed 09:55.
DONE: Patient PICC and dose teach-back, insulin and glucose teach-back, home infusion approved with delivery 15:00 today, home health first visit Fri 11/6 confirmed, prescriptions sent (wife to pick up), podiatry 11/9 booked, transport with wife 14:00.
OPEN: Wife PICC dressing-change demonstration and wound packing return demonstration (she arrives 13:30). Wound supplies for home. Weekly lab order needs ID signature. MRSA status handoff to home health, infusion pharmacy and podiatry. PCP and endocrinology appointments. AVS teach-back and work letter.` },
  ],

  tasks: [
    { id: 'tsk-001', label: 'Home infusion prior authorization approved', createdAt: t('11/2 15:30'), completedAt: t('11/4 11:30'), completedBy: 'cm-a' },
    { id: 'tsk-002', label: 'Home infusion delivery to home confirmed before discharge', createdAt: t('11/2 15:30'), completedAt: t('11/4 12:00'), completedBy: 'cm-a' },
    { id: 'tsk-003', label: 'Baseline CK reviewed before daptomycin', createdAt: t('11/2 15:30'), completedAt: t('11/2 15:30'), completedBy: 'dr-haddad' },
    { id: 'tsk-004', label: 'ID plan of care documented (daptomycin through 12/10, weekly labs)', createdAt: t('11/2 15:30'), completedAt: t('11/5 09:40'), completedBy: 'dr-lindqvist' },
    { id: 'tsk-005', label: 'Medication reconciliation complete (statin hold, metformin restart)', createdAt: t('11/2 15:30'), completedAt: t('11/5 09:30'), completedBy: 'pharm-a' },
    { id: 'tsk-006', label: 'Prescriptions sent: insulin, glucose supplies, oxycodone', createdAt: t('11/2 15:30'), completedAt: t('11/5 09:50'), completedBy: 'nurse-a' },
    { id: 'tsk-007', label: 'Home health first visit confirmed (Fri 11/6 AM, dose 5)', createdAt: t('11/2 15:30'), completedAt: t('11/4 14:00'), completedBy: 'cm-a' },
    { id: 'tsk-008', label: 'PICC care and daily dose teach-back — patient', createdAt: t('11/2 15:30'), completedAt: t('11/4 15:30'), completedBy: 'nurse-a' },
    { id: 'tsk-009', label: 'PICC dressing-change demonstration — wife', createdAt: t('11/2 15:30') },
    { id: 'tsk-010', label: 'Wound packing return demonstration — wife', createdAt: t('11/2 15:30') },
    { id: 'tsk-011', label: 'Insulin and glucose monitoring teach-back', createdAt: t('11/2 15:30'), completedAt: t('11/4 10:00'), completedBy: 'nurse-dm' },
    { id: 'tsk-012', label: 'Wound supplies for home (2-week supply)', createdAt: t('11/2 15:30') },
    { id: 'tsk-013', label: 'Podiatry follow-up booked (11/9)', createdAt: t('11/2 15:30'), completedAt: t('11/2 16:00'), completedBy: 'cm-a' },
    { id: 'tsk-014', label: 'PCP follow-up within 2 weeks scheduled', createdAt: t('11/2 15:30') },
    { id: 'tsk-015', label: 'Endocrinology appointment scheduled', createdAt: t('11/2 15:30') },
    { id: 'tsk-016', label: 'Weekly lab order signed by ID (first draw 11/9)', createdAt: t('11/2 15:30') },
    { id: 'tsk-017', label: 'MRSA status handoff to home health, infusion pharmacy and podiatry', createdAt: t('11/2 15:30') },
    { id: 'tsk-018', label: 'After-visit summary teach-back and work excuse letter', createdAt: t('11/2 15:30') },
    { id: 'tsk-019', label: 'PICC flushed and capped; peripheral IVs removed', createdAt: t('11/2 15:30'), completedAt: t('11/5 09:55'), completedBy: 'nurse-a' },
    { id: 'tsk-020', label: 'Transport home arranged (wife driving)', createdAt: t('11/2 15:30'), completedAt: t('11/5 08:00'), completedBy: 'nurse-a' },
  ],

  worklist: [
    { id: 'wl-001', kind: 'unacknowledged-order', label: 'Admission orders from Dr. Lindqvist (26 orders)', dueAt: t('10/28 19:40'), createdAt: t('10/28 18:40'), completedAt: t('10/28 19:05') },
    { id: 'wl-002', kind: 'admission-documentation', label: 'Admission nursing database, home medication review and skin assessment, due 10/29 02:40', dueAt: t('10/29 02:40'), createdAt: t('10/28 18:40'), completedAt: t('10/29 01:30') },
    { id: 'wl-003', kind: 'pain-reassessment', label: 'Pain reassessment after oxycodone 5 mg at 19:15', dueAt: t('10/28 20:15'), createdAt: t('10/28 19:15'), completedAt: t('10/28 20:10') },
    { id: 'wl-004', kind: 'shift-documentation', label: 'Pre-op checklist: NPO after midnight, CHG baths, consent, H&P — due 10/29 07:00', dueAt: t('10/29 07:00'), createdAt: t('10/28 19:30'), completedAt: t('10/29 06:50') },
    { id: 'wl-005', kind: 'unacknowledged-order', label: 'New order: NPO after midnight and OR booking (Dr. Ferreira)', dueAt: t('10/28 20:30'), createdAt: t('10/28 19:30'), completedAt: t('10/28 19:45') },
    { id: 'wl-006', kind: 'panic-result', label: 'Critical: blood cultures x2 gram-positive cocci in clusters', dueAt: t('10/29 06:55'), createdAt: t('10/29 06:25'), completedAt: t('10/29 06:40') },
    { id: 'wl-007', kind: 'unacknowledged-order', label: 'New orders: PICC placement, baseline CK, case management', dueAt: t('10/31 11:00'), createdAt: t('10/31 10:00'), completedAt: t('10/31 10:20') },
    { id: 'wl-008', kind: 'pain-reassessment', label: 'Pain reassessment after oxycodone 5 mg at 09:30', dueAt: t('10/31 10:30'), createdAt: t('10/31 09:30'), completedAt: t('10/31 10:25') },
    { id: 'wl-009', kind: 'shift-documentation', label: 'Day shift wound and skin documentation, due 10/31 19:00', dueAt: t('10/31 19:00'), createdAt: t('10/31 07:00'), completedAt: t('10/31 18:30') },
    { id: 'wl-010', kind: 'unacknowledged-order', label: 'New referrals: PCP follow-up and endocrinology', dueAt: t('11/3 10:00'), createdAt: t('11/3 09:00'), completedAt: t('11/3 09:15') },
    { id: 'wl-011', kind: 'pain-reassessment', label: 'Pain reassessment after oxycodone 5 mg at 09:15', dueAt: t('11/3 10:15'), createdAt: t('11/3 09:15'), completedAt: t('11/3 10:10') },
    { id: 'wl-012', kind: 'shift-documentation', label: 'Day shift teaching record (PICC, wound packing, insulin), due 11/3 19:00', dueAt: t('11/3 19:00'), createdAt: t('11/3 07:00'), completedAt: t('11/3 18:40') },
    { id: 'wl-013', kind: 'pain-reassessment', label: 'Pain reassessment after oxycodone 5 mg at 08:00', dueAt: t('11/5 09:00'), createdAt: t('11/5 08:00'), completedAt: t('11/5 08:55') },
    { id: 'wl-014', kind: 'unacknowledged-order', label: 'Discharge order signed 09:40 — acknowledge and start discharge workflow', dueAt: t('11/5 10:40'), createdAt: t('11/5 09:40') },
    { id: 'wl-015', kind: 'shift-documentation', label: 'Discharge education record: wife PICC and wound teach-back, AVS, before 14:00', dueAt: t('11/5 13:45'), createdAt: t('11/5 09:40') },
  ],
};
