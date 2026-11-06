// Anne Brooks: 79 F, fall at home, displaced right femoral neck fracture, right hip hemiarthroplasty
// 10/27. Discharges home with her daughter, durable medical equipment and home health on 10/31.
// All names, values and dates are fictional.
import { assess, counter, given, io, labs, pocGlucose, scheduled, shiftNurses, t, vital, vitalRows, type Timeline } from '../../../db/timeline';

const next = counter();
// Charted by the ED nurse until she went to the OR, then PACU, then 4 West day and night nurses
const who = shiftNurses('nurse-a', 'nurse-b', [{ until: t('10/27 11:00'), who: 'nurse-ed' }, { until: t('10/27 15:10'), who: 'nurse-pacu' }]);
const ed = () => 'nurse-ed';

export const anneBrooks: Timeline = {
  key: 'anne',
  stages: [
    { name: 'Admission', at: t('10/27 18:30') },
    { name: 'Treatment underway', at: t('10/29 14:00') },
    { name: 'Early discharge planning', at: t('10/30 15:00') },
    { name: 'Discharge execution', at: t('10/31 10:30') },
  ],
  patient: {
    mrn: '00482913',
    name: { given: 'Anne', family: 'Brooks' },
    birthDate: '1947-03-14',
    sex: 'F',
    allergies: ['Penicillin (childhood rash; tolerated cefazolin 10/27/2026)', 'Codeine (nausea; intolerance)'],
    codeStatus: 'DNR/DNI',
    profile: {
      language: 'English',
      location: 'Emergency Department — holding for OR',
      legalGuardian: 'None (health care proxy: Karen Brooks, daughter)',
      primaryCoverage: 'Medicare Part A/B',
      covidVaccine: 'Up to date (2025–26 dose 09/2025)',
      isolation: 'None',
      expectedDischarge: 'Not yet set',
      gmlos: '3.4 days',
      heightCm: 160,
      attendingId: 'dr-raman',
    },
    demographics: {
      preferredName: 'Anne',
      genderIdentity: 'Woman',
      maritalStatus: 'Widowed',
      race: 'White',
      ethnicity: 'Not Hispanic or Latino',
      religion: 'Methodist',
      interpreterNeeded: false,
      address: '118 Orchard Lane, Millbrook, ST 40112',
      phone: '(555) 010-0119 (home)',
      email: 'anne.brooks@example.com',
      employer: 'Retired (elementary school librarian)',
      primaryCareProvider: 'Dr. Helen Park, Millbrook Family Medicine',
      preferredPharmacy: 'Main Street Pharmacy, Millbrook, (555) 010-0450',
      secondaryCoverage: 'Medigap Plan G',
      memberId: 'MBI 4TX9-QK2-PL71',
      advanceDirective: 'POLST on file: DNR/DNI, limited additional interventions; health care proxy Karen Brooks',
      emergencyContacts: [
        { name: 'Karen Brooks', relationship: 'Daughter (health care proxy)', phone: '(555) 010-0142' },
        { name: 'Michael Brooks', relationship: 'Son (lives out of state)', phone: '(555) 010-0188' },
      ],
    },
    history: {
      medical: ['Essential hypertension (2014)', 'Type 2 diabetes mellitus, A1c 7.4% (2016)', 'Chronic kidney disease stage 3a, baseline Cr 1.1 (2022)', 'Hypothyroidism (2011)', 'Osteoporosis, no current treatment (DXA 05/2024)', 'Mild cognitive impairment, no dementia diagnosis (2025)', 'Cataract surgery both eyes (2019)'],
      surgical: ['Right hip hemiarthroplasty, posterior approach (10/27/2026)', 'Bilateral cataract extraction with lens implants (2019)', 'Total abdominal hysterectomy (1994)'],
      family: ['Mother: hip fracture at 84, osteoporosis', 'Father: myocardial infarction at 72', 'Sister: type 2 diabetes'],
      social: ['Widowed; lives alone in a two-story home, bedroom and full bath upstairs, half bath downstairs', 'Never smoker', 'Alcohol: rare, one glass of wine on holidays', 'No recreational drug use', 'Independent in ADLs before the fall; daughter helps with groceries and drives to appointments', 'Uses reading glasses and a hearing aid in the left ear', 'Retired school librarian; volunteers at the town library weekly'],
    },
  },
  changes: [
    { at: t('10/27 15:10'), profile: { location: '4 West Med-Surg' } },
    { at: t('10/30 11:00'), profile: { expectedDischarge: '10/31/2026 (target, pending stairs trial and home services)' } },
    { at: t('10/31 10:20'), profile: { expectedDischarge: '10/31/2026 — discharge order signed, leaving 13:00' } },
  ],

  encounters: [
    { id: 'enc-001', type: 'Inpatient', status: 'in-progress', department: '4 West Med-Surg', room: '412A', providerId: 'dr-raman', reason: 'Mechanical fall at home — displaced right femoral neck fracture', startedAt: t('10/26 20:15'), endedAt: null },
    { id: 'enc-002', type: 'Emergency', status: 'finished', department: 'Emergency Department', room: 'ED 14', providerId: 'dr-nakamura', reason: 'Fall at home, right hip pain, unable to bear weight', startedAt: t('10/26 16:40'), endedAt: t('10/26 20:15') },
    { id: 'enc-003', type: 'Office Visit', status: 'finished', department: 'Millbrook Family Medicine', room: 'Clinic', providerId: 'external', reason: 'Diabetes and hypertension follow-up; A1c 7.2%', startedAt: t('08/12 10:20'), endedAt: t('08/12 10:50') },
    { id: 'enc-004', type: 'Office Visit', status: 'finished', department: 'Millbrook Family Medicine', room: 'Clinic', providerId: 'external', reason: 'Annual wellness visit; cognitive screen (MoCA 24/30)', startedAt: t('02/10 09:00'), endedAt: t('02/10 09:45') },
    { id: 'enc-005', type: 'Office Visit', status: 'planned', department: 'Orthopedic Surgery Clinic', room: 'Clinic', providerId: 'dr-raman', reason: 'Post-op wound check and staple removal', startedAt: t('11/10 09:30'), endedAt: null, bookedAt: t('10/31 09:40') },
  ],

  assignments: [
    { id: 'asg-001', practitionerId: 'nurse-ed', startedAt: t('10/26 16:40'), endedAt: t('10/27 11:00') },
    { id: 'asg-002', practitionerId: 'dr-raman', startedAt: t('10/26 20:15') },
    { id: 'asg-003', practitionerId: 'dr-osei', startedAt: t('10/26 22:00') },
    { id: 'asg-004', practitionerId: 'nurse-pacu', startedAt: t('10/27 13:10'), endedAt: t('10/27 15:10') },
    { id: 'asg-005', practitionerId: 'nurse-a', startedAt: t('10/27 15:10') },
    { id: 'asg-006', practitionerId: 'nurse-b', startedAt: t('10/27 19:00') },
    { id: 'asg-007', practitionerId: 'pt-a', startedAt: t('10/28 09:00') },
    { id: 'asg-008', practitionerId: 'cm-a', startedAt: t('10/28 11:00') },
    { id: 'asg-009', practitionerId: 'ot-a', startedAt: t('10/28 13:30') },
    { id: 'asg-010', practitionerId: 'sw-a', startedAt: t('10/30 10:00') },
    { id: 'asg-011', practitionerId: 'pharm-a', startedAt: t('10/30 14:00') },
  ],

  observations: [
    ...vitalRows([
      ['10/26 16:45', 98.0, 96, 152, 84, 18, 96, 0, 8],
      ['10/26 18:40', null, 90, 146, 80, 16, 96, 0, 3],
      ['10/26 22:00', 98.2, 84, 148, 78, 16, 96, 0, 3],
      ['10/27 02:00', null, 82, 142, 76, 16, 95, 0, 3],
      ['10/27 06:00', 98.6, 80, 144, 78, 16, 95, 0, 4],
      ['10/27 10:30', null, 84, 150, 82, 16, 96, 0, 4],
      ['10/27 13:15', 97.9, 78, 112, 60, 14, 97, 3, 2],
      ['10/27 14:30', 98.1, 82, 114, 62, 16, 96, 2, 3],
      ['10/27 15:10', 98.4, 88, 118, 64, 16, 95, 2, 5],
      ['10/27 16:25', null, 86, 116, 62, 16, 95, 2, 4],
      ['10/27 17:50', null, 84, 120, 64, 16, 95, 2, 4],
      ['10/27 19:30', 98.6, 84, 122, 66, 16, 95, 2, 4],
      ['10/27 23:30', 98.8, 82, 120, 64, 16, 94, 2, 3],
      ['10/28 03:30', 99.0, 90, 126, 68, 18, 94, 2, 5],
      ['10/28 07:30', 99.1, 84, 124, 66, 16, 95, 1, 4],
      ['10/28 11:30', 99.3, 82, 128, 70, 16, 96, 0, 4],
      ['10/28 15:30', 99.4, 80, 130, 70, 16, 95, 0, 3],
      ['10/28 19:30', 99.6, 88, 134, 72, 18, 95, 0, 4],
      ['10/28 23:30', 99.2, 102, 148, 82, 20, 95, 0, 5],
      ['10/29 03:30', 98.9, 90, 138, 74, 18, 95, 0, 4],
      ['10/29 07:30', 99.2, 76, 132, 70, 16, 96, 0, 3],
      ['10/29 11:30', 99.0, 74, 134, 72, 16, 97, 0, 3],
      ['10/29 13:45', null, 78, 136, 70, 16, 96, 0, 2],
      ['10/29 15:30', 98.8, 78, 136, 72, 16, 96, 0, 2],
      ['10/29 19:30', 99.0, 76, 138, 74, 16, 96, 0, 3],
      ['10/29 23:30', 98.6, 72, 134, 70, 16, 95, 0, 2],
      ['10/30 03:30', 98.4, 70, 132, 68, 16, 95, 0, 2],
      ['10/30 07:30', 98.6, 74, 136, 72, 16, 96, 0, 3],
      ['10/30 11:30', 98.8, 78, 134, 70, 16, 97, 0, 3],
      ['10/30 14:40', 98.6, 76, 132, 70, 16, 97, 0, 3],
      ['10/30 19:30', 98.6, 74, 138, 72, 16, 96, 0, 2],
      ['10/30 23:30', 98.2, 70, 130, 68, 16, 95, 0, 1],
      ['10/31 03:30', 98.4, 68, 128, 66, 16, 96, 0, 1],
      ['10/31 07:30', 98.4, 72, 134, 70, 16, 97, 0, 2],
      ['10/31 10:15', 98.6, 74, 132, 70, 16, 97, 0, 2],
    ], who, next),
    vital(t('10/26 17:10'), 'weight', 68, 'nurse-ed', next),
    vital(t('10/30 06:00'), 'weight', 68.4, 'nurse-b', next),
    ...labs('10/26 17:15', { wbc: 9.8, 'hemoglobin-f': 12.1, 'hematocrit-f': 36.4, platelets: 238 }, 'nurse-ed', next),
    ...labs('10/26 17:15', { sodium: 138, potassium: 4.2, chloride: 102, co2: 25, bun: 22, creatinine: 1.1, glucose: 162, calcium: 9.3, egfr: 52 }, 'nurse-ed', next),
    ...labs('10/26 17:15', { pt: 11.8, inr: 1.0, hba1c: 7.4, tsh: 2.4 }, 'nurse-ed', next),
    ...labs('10/27 16:30', { wbc: 11.2, 'hemoglobin-f': 10.4, 'hematocrit-f': 31.5, platelets: 214 }, 'nurse-a', next),
    ...labs('10/27 16:30', { sodium: 136, potassium: 4.0, chloride: 104, co2: 24, bun: 20, creatinine: 1.1, glucose: 178, calcium: 8.7, egfr: 52 }, 'nurse-a', next),
    ...labs('10/28 05:30', { wbc: 10.6, 'hemoglobin-f': 9.2, 'hematocrit-f': 27.8, platelets: 205 }, 'nurse-b', next),
    ...labs('10/28 05:30', { sodium: 135, potassium: 4.1, chloride: 103, co2: 24, bun: 20, creatinine: 1.2, glucose: 168, calcium: 8.6, egfr: 48, magnesium: 1.8 }, 'nurse-b', next),
    ...labs('10/28 07:15', { 'vitamin-d': 18 }, 'nurse-a', next),
    ...labs('10/29 05:30', { wbc: 9.6, 'hemoglobin-f': 9.4, 'hematocrit-f': 28.4, platelets: 228 }, 'nurse-b', next),
    ...labs('10/29 05:30', { sodium: 137, potassium: 4.3, chloride: 102, co2: 25, bun: 19, creatinine: 1.2, glucose: 138, calcium: 8.8, egfr: 48 }, 'nurse-b', next),
    ...labs('10/30 05:30', { wbc: 8.9, 'hemoglobin-f': 9.6, 'hematocrit-f': 29.0, platelets: 256 }, 'nurse-b', next),
    ...labs('10/30 05:30', { sodium: 138, potassium: 4.2, chloride: 103, co2: 26, bun: 17, creatinine: 1.1, glucose: 132, calcium: 8.9, egfr: 52 }, 'nurse-b', next),
    ...labs('10/31 05:30', { wbc: 8.4, 'hemoglobin-f': 9.7, 'hematocrit-f': 29.3, platelets: 281 }, 'nurse-b', next),
    ...labs('10/31 05:30', { sodium: 138, potassium: 4.4, chloride: 102, co2: 26, bun: 16, creatinine: 1.1, glucose: 128, calcium: 9.0, egfr: 52 }, 'nurse-b', next),
    ...pocGlucose([['10/27 17:00', 184], ['10/27 21:00', 196], ['10/28 07:30', 152], ['10/28 11:30', 188], ['10/28 16:30', 174], ['10/28 21:00', 201], ['10/29 07:30', 138], ['10/30 07:30', 128], ['10/31 07:30', 126]], who, next),
  ],

  conditions: [
    { id: 'cnd-001', display: 'Displaced fracture of right femoral neck, s/p hemiarthroplasty', code: 'S72.031A', principal: true, notedAt: t('10/26 17:55') },
    { id: 'cnd-002', display: 'Essential hypertension', code: 'I10', principal: false, notedAt: t('05/01/2014') },
    { id: 'cnd-003', display: 'Type 2 diabetes mellitus with diabetic chronic kidney disease', code: 'E11.22', principal: false, notedAt: t('03/15/2016') },
    { id: 'cnd-004', display: 'Chronic kidney disease, stage 3a', code: 'N18.31', principal: false, notedAt: t('06/20/2022') },
    { id: 'cnd-005', display: 'Hypothyroidism', code: 'E03.9', principal: false, notedAt: t('01/10/2011') },
    { id: 'cnd-006', display: 'Age-related osteoporosis', code: 'M81.0', principal: false, notedAt: t('05/22/2024') },
    { id: 'cnd-007', display: 'Mild cognitive impairment', code: 'G31.84', principal: false, notedAt: t('02/10/2025') },
    { id: 'cnd-008', display: 'Acute postoperative blood loss anemia', code: 'D62', principal: false, notedAt: t('10/28 07:00') },
    { id: 'cnd-009', display: 'Postoperative delirium', code: 'F05', principal: false, notedAt: t('10/29 00:40'), resolvedAt: t('10/30 09:45') },
    { id: 'cnd-010', display: 'Constipation, opioid-related', code: 'K59.03', principal: false, notedAt: t('10/29 09:30'), resolvedAt: t('10/30 11:00') },
    { id: 'cnd-011', display: 'Vitamin D deficiency', code: 'E55.9', principal: false, notedAt: t('10/28 10:30') },
  ],

  medications: [
    { id: 'med-h01', display: 'Lisinopril', dose: '20 mg', route: 'PO', frequency: 'daily', kind: 'home', status: 'held', changes: [{ at: t('10/29 10:00'), status: 'active', comment: 'Resumed 10/29 — BP back in 130s' }], indication: 'Hypertension', prescriberId: 'external', startedAt: t('05/01/2014'), comment: 'Held on admission: BP 118/64 after surgery, below baseline 140s/80s' },
    { id: 'med-h02', display: 'Metformin', dose: '500 mg', route: 'PO', frequency: 'twice daily with meals', kind: 'home', status: 'held', changes: [{ at: t('10/29 10:00'), status: 'active', comment: 'Resumed 10/29; eGFR 48' }], indication: 'Type 2 diabetes', prescriberId: 'external', startedAt: t('03/15/2016'), comment: 'Held peri-operatively; insulin correction in hospital' },
    { id: 'med-h03', display: 'Levothyroxine', dose: '75 mcg', route: 'PO', frequency: 'daily before breakfast', kind: 'home', indication: 'Hypothyroidism', prescriberId: 'external', startedAt: t('01/10/2011'), comment: 'Continued' },
    { id: 'med-h04', display: 'Cholecalciferol (vitamin D3)', dose: '2,000 units', route: 'PO', frequency: 'daily', kind: 'home', changes: [{ at: t('10/28 09:30'), status: 'active', comment: 'Continued; level 18 ng/mL on 10/28' }], indication: 'Osteoporosis', prescriberId: 'external', startedAt: t('05/22/2024'), comment: 'Continued' },
    { id: 'med-h05', display: 'Calcium carbonate', dose: '600 mg', route: 'PO', frequency: 'twice daily', kind: 'home', indication: 'Osteoporosis', prescriberId: 'external', startedAt: t('05/22/2024'), comment: 'Resume at home' },
    { id: 'med-h06', display: 'Acetaminophen', dose: '500 mg', route: 'PO', frequency: 'every 6 hours as needed', kind: 'home', indication: 'Arthritis pain', prescriberId: 'external', startedAt: t('01/01/2020'), comment: 'Replaced by scheduled 1,000 mg every 8 hours after surgery' },

    { id: 'med-001', display: 'Fentanyl', dose: '50 mcg', route: 'IV', frequency: 'once', kind: 'scheduled', indication: 'Hip fracture pain (ED)', prescriberId: 'dr-nakamura', startedAt: t('10/26 17:00'), endedAt: t('10/26 17:05'), endStatus: 'completed', comment: '' },
    { id: 'med-002', display: 'Cefazolin', dose: '2 g', route: 'IV', frequency: 'once, pre-incision', kind: 'scheduled', indication: 'Surgical prophylaxis', prescriberId: 'dr-raman', startedAt: t('10/27 11:30'), endedAt: t('10/27 11:40'), endStatus: 'completed', comment: 'Penicillin allergy is a remote rash; cefazolin tolerated' },
    { id: 'med-003', display: 'Tranexamic acid', dose: '1 g', route: 'IV', frequency: 'once, at incision', kind: 'scheduled', indication: 'Surgical blood loss', prescriberId: 'dr-whitaker', startedAt: t('10/27 12:00'), endedAt: t('10/27 12:05'), endStatus: 'completed', comment: '' },
    { id: 'med-004', display: 'Acetaminophen IV', dose: '1,000 mg', route: 'IV', frequency: 'once', kind: 'scheduled', indication: 'Post-op pain (PACU)', prescriberId: 'dr-whitaker', startedAt: t('10/27 13:25'), endedAt: t('10/27 13:30'), endStatus: 'completed', comment: '' },
    { id: 'med-005', display: 'Lactated Ringer\'s', dose: '75 mL/hr', route: 'IV', frequency: 'continuous', kind: 'continuous', indication: 'Maintenance fluids until tolerating PO', prescriberId: 'dr-raman', startedAt: t('10/27 14:30'), endedAt: t('10/28 10:00'), comment: '' },
    { id: 'med-006', display: 'Cefazolin', dose: '2 g', route: 'IV', frequency: 'every 8 hours x 2 doses', kind: 'scheduled', indication: 'Post-op prophylaxis (24 h)', prescriberId: 'dr-raman', startedAt: t('10/27 14:30'), endedAt: t('10/28 03:00'), endStatus: 'completed', comment: 'Last dose 10/28 03:00' },
    { id: 'med-007', display: 'Acetaminophen', dose: '1,000 mg', route: 'PO', frequency: 'every 8 hours', kind: 'scheduled', indication: 'Pain (multimodal)', prescriberId: 'dr-raman', startedAt: t('10/27 14:30'), comment: 'Max 3 g/day' },
    { id: 'med-008', display: 'Oxycodone', dose: '5 mg', route: 'PO', frequency: 'every 4 hours as needed', kind: 'prn', indication: 'Moderate to severe pain (4–10)', prescriberId: 'dr-raman', startedAt: t('10/27 14:30'), endedAt: t('10/29 10:00'), comment: '', endComment: 'Reduced to 2.5 mg after delirium' },
    { id: 'med-009', display: 'Ondansetron', dose: '4 mg', route: 'IV', frequency: 'every 8 hours as needed', kind: 'prn', indication: 'Nausea or vomiting', prescriberId: 'dr-raman', startedAt: t('10/27 14:30'), endedAt: t('10/29 10:15'), comment: '', endComment: 'Changed to ODT when IV removed' },
    { id: 'med-010', display: 'Enoxaparin', dose: '40 mg', route: 'SC', frequency: 'daily', kind: 'scheduled', indication: 'VTE prophylaxis after hip fracture surgery — 28 days, through 11/24', prescriberId: 'dr-raman', startedAt: t('10/27 14:30'), comment: 'First dose 10/28 09:00 (12+ h after spinal)' },
    { id: 'med-011', display: 'Senna-docusate 8.6-50 mg', dose: '2 tablets', route: 'PO', frequency: 'twice daily', kind: 'scheduled', indication: 'Opioid-induced constipation prevention', prescriberId: 'dr-raman', startedAt: t('10/27 14:30'), comment: 'Hold for loose stools' },
    { id: 'med-012', display: 'Insulin lispro correction (low dose)', dose: 'per scale', route: 'SC', frequency: 'before meals and at bedtime', kind: 'scheduled', indication: 'Hyperglycemia while metformin held', prescriberId: 'dr-osei', startedAt: t('10/27 14:30'), endedAt: t('10/29 10:00'), comment: 'AC: 150–199 1 unit, 200–249 2 units; HS: 200–249 1 unit' },
    { id: 'med-013', display: 'Levothyroxine', dose: '75 mcg', route: 'PO', frequency: 'daily at 06:00', kind: 'scheduled', indication: 'Hypothyroidism', prescriberId: 'dr-osei', startedAt: t('10/27 14:30'), comment: 'Give on empty stomach' },
    { id: 'med-014', display: 'Cholecalciferol (vitamin D3)', dose: '2,000 units', route: 'PO', frequency: 'daily', kind: 'scheduled', indication: 'Osteoporosis, vitamin D deficiency', prescriberId: 'dr-osei', startedAt: t('10/27 14:30'), comment: '' },
    { id: 'med-015', display: 'Lisinopril', dose: '20 mg', route: 'PO', frequency: 'daily', kind: 'scheduled', indication: 'Hypertension', prescriberId: 'dr-osei', startedAt: t('10/29 10:00'), comment: 'Hold for SBP < 100' },
    { id: 'med-016', display: 'Metformin', dose: '500 mg', route: 'PO', frequency: 'twice daily with meals', kind: 'scheduled', indication: 'Type 2 diabetes', prescriberId: 'dr-osei', startedAt: t('10/29 10:00'), comment: '' },
    { id: 'med-017', display: 'Oxycodone', dose: '2.5 mg', route: 'PO', frequency: 'every 6 hours as needed', kind: 'prn', indication: 'Moderate pain (4–6); give 30 min before PT', prescriberId: 'dr-raman', startedAt: t('10/29 10:00'), comment: 'Lower dose after post-op delirium' },
    { id: 'med-018', display: 'Ondansetron ODT', dose: '4 mg', route: 'PO', frequency: 'every 8 hours as needed', kind: 'prn', indication: 'Nausea', prescriberId: 'dr-raman', startedAt: t('10/29 10:15'), comment: '' },
    { id: 'med-019', display: 'Polyethylene glycol 3350', dose: '17 g', route: 'PO', frequency: 'daily', kind: 'scheduled', indication: 'Constipation', prescriberId: 'dr-osei', startedAt: t('10/29 10:00'), comment: 'Hold for loose stools' },
    { id: 'med-020', display: 'Melatonin', dose: '3 mg', route: 'PO', frequency: 'nightly at 21:00', kind: 'scheduled', indication: 'Sleep protection, delirium prevention', prescriberId: 'dr-osei', startedAt: t('10/29 10:00'), comment: '' },
    { id: 'med-021', display: 'Bisacodyl', dose: '10 mg', route: 'PR', frequency: 'daily as needed', kind: 'prn', indication: 'No bowel movement in 48 hours', prescriberId: 'dr-osei', startedAt: t('10/29 10:00'), comment: '' },
  ],

  administrations: [
    ...given('med-001', [['10/26 17:05', '50 mcg', 'Pain 8/10 right hip; before fascia iliaca block']], ed, next),
    ...given('med-002', [['10/27 11:40', '2 g', 'Given in OR by anesthesia']], who, next),
    ...given('med-003', [['10/27 12:05', '1 g', 'Given in OR by anesthesia']], who, next),
    ...given('med-004', [['10/27 13:30', '1,000 mg', 'PACU']], who, next),
    ...given('med-005', [
      ['10/27 15:10', '75 mL/hr', 'Arrived from PACU infusing; 400 mL left in bag', 'rate-verified'],
      ['10/27 19:40', '75 mL/hr', 'New 1,000 mL bag', 'new-bag'],
      ['10/28 07:30', '75 mL/hr', 'Rate verified at shift change', 'rate-verified'],
      ['10/28 10:00', '0 mL/hr', 'Stopped per order; tolerating PO. IV saline locked', 'stopped'],
    ], who, next),
    ...given('med-006', [['10/27 19:00', '2 g'], ['10/28 03:00', '2 g', 'Final post-op dose']], who, next),
    ...scheduled('med-007', '1,000 mg', ['06:00', '14:00', '22:00'], '10/27 22:00', '10/31 22:00', who, next),
    ...given('med-008', [
      ['10/27 15:30', '5 mg', 'Pain 5/10 right hip on arrival'],
      ['10/27 19:50', '5 mg', 'Pain 5/10 with repositioning'],
      ['10/28 00:40', '5 mg', 'Pain 6/10, awake'],
      ['10/28 08:10', '5 mg', 'Pain 5/10; before first PT session'],
      ['10/28 14:20', '5 mg', 'Pain 5/10 after OT'],
      ['10/28 20:15', '5 mg', 'Pain 5/10'],
      ['10/29 07:10', '5 mg', 'Pain 4/10; before PT'],
    ], who, next),
    ...given('med-009', [['10/27 16:20', '4 mg', 'Nausea after arrival from PACU'], ['10/28 09:20', '4 mg', 'Nausea after PT']], who, next),
    ...scheduled('med-010', '40 mg', ['09:00'], '10/28 09:00', '10/31 09:00', who, next, {
      '10/31 09:00': { comment: 'Given by RN with daughter Karen observing; return demonstration planned' },
    }),
    ...scheduled('med-011', '2 tablets', ['09:00', '21:00'], '10/27 21:00', '10/31 21:00', who, next, {
      '10/27 21:00': { status: 'refused', comment: 'Nauseated; declined' },
      '10/28 21:00': { status: 'refused', comment: 'Restless and confused; declined pills' },
    }),
    ...given('med-012', [
      ['10/27 17:00', '1 unit', 'POC glucose 184'],
      ['10/27 21:00', '0 units', 'POC glucose 196; no bedtime coverage below 200', 'held'],
      ['10/28 07:30', '1 unit', 'POC glucose 152'],
      ['10/28 11:30', '1 unit', 'POC glucose 188'],
      ['10/28 16:30', '1 unit', 'POC glucose 174'],
      ['10/28 21:00', '1 unit', 'POC glucose 201'],
      ['10/29 07:30', '0 units', 'POC glucose 138; no coverage needed', 'held'],
    ], who, next),
    ...scheduled('med-013', '75 mcg', ['06:00'], '10/28 06:00', '10/31 06:00', who, next),
    ...scheduled('med-014', '2,000 units', ['09:00'], '10/28 09:00', '10/31 09:00', who, next),
    ...given('med-015', [['10/29 11:00', '20 mg', 'First dose; BP 134/72']], who, next),
    ...scheduled('med-015', '20 mg', ['09:00'], '10/30 09:00', '10/31 09:00', who, next),
    ...scheduled('med-016', '500 mg', ['08:00', '17:00'], '10/29 17:00', '10/31 17:00', who, next),
    ...given('med-017', [
      ['10/29 13:20', '2.5 mg', 'Pain 4/10 after PT'],
      ['10/29 21:10', '2.5 mg', 'Pain 4/10 at bedtime'],
      ['10/30 08:20', '2.5 mg', 'Before PT'],
      ['10/31 07:50', '2.5 mg', 'Before stairs trial'],
    ], who, next),
    ...given('med-019', [['10/29 11:00', '17 g', 'First dose']], who, next),
    ...scheduled('med-019', '17 g', ['09:00'], '10/30 09:00', '10/31 09:00', who, next),
    ...scheduled('med-020', '3 mg', ['21:00'], '10/29 21:00', '10/31 21:00', who, next),
    ...given('med-021', [['10/30 06:30', '10 mg', 'No BM since 10/26']], who, next),
  ],

  orders: [
    { id: 'ord-001', category: 'Imaging', display: 'XR pelvis and right hip, 2 views', detail: 'Fall, right hip pain, shortened and externally rotated leg', priority: 'STAT', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/26 16:55'), endedAt: t('10/26 17:55') },
    { id: 'ord-002', category: 'Imaging', display: 'CT head without contrast', detail: 'Fall, age > 65; no anticoagulants', priority: 'STAT', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/26 16:56'), endedAt: t('10/26 18:05') },
    { id: 'ord-003', category: 'Imaging', display: 'XR chest, 1 view', detail: 'Pre-operative', priority: 'Urgent', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/26 16:57'), endedAt: t('10/26 18:10') },
    { id: 'ord-004', category: 'Cardiology', display: 'ECG 12-lead', detail: 'Pre-operative', priority: 'STAT', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/26 16:57'), endedAt: t('10/26 17:30') },
    { id: 'ord-005', category: 'Labs', display: 'CBC, BMP, PT/INR, type and screen, HbA1c, TSH', detail: 'ED pre-operative labs', priority: 'STAT', mode: 'standard', orderedById: 'dr-nakamura', enteredById: 'dr-nakamura', orderedAt: t('10/26 16:58'), endedAt: t('10/26 18:20') },
    { id: 'ord-006', category: 'Admission', display: 'Admit to inpatient', detail: 'Orthopedic Surgery, 4 West Med-Surg; attending Dr. Raman; hospitalist co-management (Dr. Osei)', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/26 20:15') },
    { id: 'ord-007', category: 'Code Status', display: 'DNR/DNI', detail: 'Reconfirmed with patient and health care proxy (daughter) 10/26; POLST on file; limited additional interventions', priority: 'Routine', mode: 'standard', orderedById: 'dr-osei', enteredById: 'dr-osei', orderedAt: t('10/26 22:50') },
    { id: 'ord-008', category: 'Surgery', display: 'Right hip hemiarthroplasty', detail: 'Posterior approach; cemented bipolar; spinal anesthesia; consent signed', priority: 'Urgent', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/26 21:00'), endedAt: t('10/27 13:10') },
    { id: 'ord-009', category: 'Diet', display: 'NPO after midnight', detail: 'For OR 10/27', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/26 21:00'), endedAt: t('10/27 14:30') },
    { id: 'ord-010', category: 'Labs', display: 'MRSA/MSSA nares PCR', detail: 'Pre-operative screen', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/26 21:00'), endedAt: t('10/27 02:30') },
    { id: 'ord-011', category: 'Imaging', display: 'XR right hip, 1 view, portable (post-op)', detail: 'In PACU', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 13:30'), endedAt: t('10/27 14:40') },
    { id: 'ord-012', category: 'Activity', display: 'Weight bearing as tolerated, right lower extremity', detail: 'Posterior hip precautions: no hip flexion past 90°, no crossing legs, no inward rotation; abduction pillow in bed', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-013', category: 'Nursing', display: 'Vital signs every 4 hours', detail: 'Notify for SBP < 95 or > 170, HR > 110, SpO2 < 92%, temp ≥ 101.0 °F', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-014', category: 'Nursing', display: 'Neurovascular checks right leg every 4 hours x 24 hours', detail: 'Color, warmth, cap refill, pulses, sensation, movement', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30'), endedAt: t('10/28 15:00') },
    { id: 'ord-015', category: 'Nursing', display: 'Neurovascular checks right leg every shift', detail: 'After the first 24 hours', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/28 15:00') },
    { id: 'ord-016', category: 'Nursing', display: 'POC glucose before meals and at bedtime', detail: 'With low-dose correction scale', priority: 'Routine', mode: 'standard', orderedById: 'dr-osei', enteredById: 'dr-osei', orderedAt: t('10/27 14:30'), endedAt: t('10/29 10:00'), endStatus: 'discontinued' },
    { id: 'ord-017', category: 'Nursing', display: 'POC glucose fasting daily', detail: 'Notify for glucose < 70 or > 250', priority: 'Routine', mode: 'standard', orderedById: 'dr-osei', enteredById: 'dr-osei', orderedAt: t('10/29 10:00') },
    { id: 'ord-018', category: 'Diet', display: 'Consistent carbohydrate diet', detail: '60 g carbohydrate per meal; advance as tolerated once nausea resolves', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-019', category: 'Nursing', display: 'Fall precautions — high risk', detail: 'Bed alarm on, non-skid socks, call light in reach, hourly rounding, assist x1 with walker', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-020', category: 'Nursing', display: 'Delirium precautions', detail: 'Glasses and hearing aid on, reorient often, lights on by day and off at night, cluster night care, family at bedside', priority: 'Routine', mode: 'standard', orderedById: 'dr-osei', enteredById: 'dr-osei', orderedAt: t('10/27 14:30') },
    { id: 'ord-021', category: 'Nursing', display: 'Incentive spirometry', detail: '10 times per hour while awake', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-022', category: 'Nursing', display: 'Sequential compression devices, bilateral', detail: 'While in bed', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-023', category: 'Nursing', display: 'Ice to right hip', detail: '20 minutes every 2 hours as needed', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-024', category: 'Nursing', display: 'Surgical dressing: leave intact', detail: 'Silver hydrofiber dressing; reinforce if more than half saturated; call ortho for drainage or wound changes', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-025', category: 'Nursing', display: 'Oxygen via nasal cannula', detail: 'Titrate to SpO2 ≥ 92%; wean to room air', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30'), endedAt: t('10/28 11:30') },
    { id: 'ord-026', category: 'Nursing', display: 'Bladder scan every 6 hours as needed; straight cath for volume > 400 mL', detail: 'Post spinal anesthesia, no Foley', priority: 'Routine', mode: 'phone', orderedById: 'dr-osei', enteredById: 'nurse-b', orderedAt: t('10/27 22:40'), cosignedAt: t('10/28 08:15'), endedAt: t('10/28 22:40') },
    { id: 'ord-027', category: 'Labs', display: 'CBC daily (AM)', detail: 'Through 10/31', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-028', category: 'Labs', display: 'Basic metabolic panel daily (AM)', detail: 'Through 10/31', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-029', category: 'Therapy', display: 'PT evaluate and treat', detail: 'Start POD 1; WBAT right leg; posterior hip precautions', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30'), changes: [{ at: t('10/29 08:00'), status: 'active', detail: 'Twice daily: gait, stairs and car transfer training; WBAT, posterior hip precautions' }] },
    { id: 'ord-030', category: 'Therapy', display: 'OT evaluate and treat', detail: 'ADLs with hip precautions; hip kit', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30'), changes: [{ at: t('10/29 08:00'), status: 'active', detail: 'Twice daily: lower body dressing with hip kit, toilet and shower transfers' }] },
    { id: 'ord-031', category: 'Consults', display: 'Consult case management', detail: 'Discharge planning: lives alone in a two-story home', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/27 14:30') },
    { id: 'ord-032', category: 'Labs', display: 'Vitamin D, 25-hydroxy', detail: 'Fragility fracture workup', priority: 'Routine', mode: 'standard', orderedById: 'dr-osei', enteredById: 'dr-osei', orderedAt: t('10/27 23:00'), endedAt: t('10/28 09:30') },
    { id: 'ord-033', category: 'Nursing', display: 'Hold PRN oxycodone overnight; reassess in morning', detail: 'Acute confusion; acetaminophen scheduled continues', priority: 'Routine', mode: 'phone', orderedById: 'dr-osei', enteredById: 'nurse-b', orderedAt: t('10/29 00:50'), cosignedAt: t('10/29 08:40'), endedAt: t('10/29 08:00') },
    { id: 'ord-034', category: 'Nursing', display: 'Delirium screen (CAM) every shift', detail: 'Notify hospitalist if positive', priority: 'Routine', mode: 'standard', orderedById: 'dr-osei', enteredById: 'dr-osei', orderedAt: t('10/29 08:00') },
    { id: 'ord-035', category: 'Nursing', display: 'Bowel regimen: notify if no BM by POD 3', detail: 'Polyethylene glycol daily, senna BID, bisacodyl PR PRN', priority: 'Routine', mode: 'standard', orderedById: 'dr-osei', enteredById: 'dr-osei', orderedAt: t('10/29 08:00') },
    { id: 'ord-036', category: 'Nursing', display: 'Saline lock peripheral IV', detail: 'Remove when no longer needed', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/28 10:00'), endedAt: t('10/29 09:00') },
    { id: 'ord-037', category: 'Consults', display: 'Consult social work', detail: 'Caregiver support; home vs skilled nursing facility discussion', priority: 'Routine', mode: 'standard', orderedById: 'dr-osei', enteredById: 'dr-osei', orderedAt: t('10/29 09:30') },
    { id: 'ord-038', category: 'Equipment', display: 'DME: front-wheeled walker', detail: 'Deliver to bedside before discharge; Medicare-covered', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'cm-a', orderedAt: t('10/30 11:30'), changes: [{ at: t('10/31 08:30'), status: 'active', detail: 'Delivered to bedside 10/31 08:30' }] },
    { id: 'ord-039', category: 'Equipment', display: 'DME: 3-in-1 bedside commode', detail: 'Home delivery requested Sat 10/31 for first-floor setup; weekend window not yet confirmed', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'cm-a', orderedAt: t('10/30 11:30') },
    { id: 'ord-040', category: 'Referrals', display: 'Home health referral: PT, OT and RN', detail: 'Start of care within 48 h (Mon 11/2). RN: enoxaparin teaching, medication check, week-1 CBC and BMP', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'cm-a', orderedAt: t('10/30 12:00'), changes: [{ at: t('10/31 08:00'), status: 'active', detail: 'Accepted by Riverbend Home Health 10/31 08:00; start-of-care visit Mon 11/2 awaiting confirmation' }] },
    { id: 'ord-041', category: 'Referrals', display: 'Follow-up: Orthopedic Surgery (Dr. Raman)', detail: 'Wound check and staple removal 11/10; X-ray at 6 weeks', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/30 12:05'), changes: [{ at: t('10/31 09:40'), status: 'active', detail: 'Booked Tue 11/10 09:30; X-ray at 6 weeks' }] },
    { id: 'ord-042', category: 'Referrals', display: 'Follow-up: Primary care (Dr. Helen Park)', detail: 'Visit by 11/6 for BP, diabetes, kidney function, Hgb recheck; start osteoporosis treatment', priority: 'Routine', mode: 'standard', orderedById: 'dr-osei', enteredById: 'dr-osei', orderedAt: t('10/30 12:05') },
    { id: 'ord-043', category: 'Medications', display: 'Enoxaparin 40 mg/0.4 mL prefilled syringe (discharge prescription)', detail: 'Inject 40 mg SC daily through 11/24 (28 days total); #24 syringes; sharps container', priority: 'Routine', mode: 'standard', status: 'pended', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/30 14:30'), releaseOn: 'Discharge', changes: [{ at: t('10/31 10:20'), status: 'completed', detail: 'Inject 40 mg SC daily through 11/24; #24. Sent to meds-to-beds pharmacy, ready by noon' }] },
    { id: 'ord-044', category: 'Medications', display: 'Oxycodone 2.5 mg tablet (discharge prescription)', detail: 'Every 6 hours as needed for moderate pain; #10, no refills; short course', priority: 'Routine', mode: 'standard', status: 'pended', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/30 14:30'), releaseOn: 'Discharge', changes: [{ at: t('10/31 10:20'), status: 'completed', detail: '#10, no refills. Sent to meds-to-beds pharmacy' }] },
    { id: 'ord-045', category: 'Medications', display: 'Polyethylene glycol 3350 (discharge prescription)', detail: '17 g daily while taking oxycodone; hold for loose stools', priority: 'Routine', mode: 'standard', status: 'pended', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/30 14:30'), releaseOn: 'Discharge', changes: [{ at: t('10/31 10:20'), status: 'completed', detail: '17 g daily while on oxycodone. Sent to meds-to-beds pharmacy' }] },
    { id: 'ord-046', category: 'Discharge', display: 'Discharge patient', detail: 'Disposition: home with home health; daughter staying 2 weeks · Condition: stable · Diet: consistent carbohydrate · Activity: WBAT right leg with posterior hip precautions', priority: 'Routine', mode: 'standard', orderedById: 'dr-raman', enteredById: 'dr-raman', orderedAt: t('10/31 10:20') },
  ],

  reports: [
    { id: 'rpt-001', category: 'imaging', display: 'XR pelvis and right hip, 2 views', orderedById: 'dr-nakamura', performer: 'Dr. Alan Brewer, Radiology', performedAt: t('10/26 17:20'), versions: [{ at: t('10/26 17:55'), status: 'final', findings: 'Displaced fracture through the right femoral neck with superior migration and external rotation of the femoral shaft (Garden IV). Femoral head remains in the acetabulum. Diffuse osteopenia. Mild degenerative narrowing of both hip joints. Left hip and pelvic ring intact.', impression: 'Displaced right femoral neck fracture (Garden IV).' }] },
    { id: 'rpt-002', category: 'imaging', display: 'CT head without contrast', orderedById: 'dr-nakamura', performer: 'Dr. Alan Brewer, Radiology', performedAt: t('10/26 17:35'), versions: [{ at: t('10/26 18:05'), status: 'final', findings: 'No intracranial hemorrhage, mass effect, midline shift or acute territorial infarct. Mild chronic small vessel ischemic change. Age-appropriate volume loss. No skull fracture.', impression: 'No acute intracranial abnormality.' }] },
    { id: 'rpt-003', category: 'imaging', display: 'XR chest, 1 view', orderedById: 'dr-nakamura', performer: 'Dr. Alan Brewer, Radiology', performedAt: t('10/26 17:40'), versions: [{ at: t('10/26 18:10'), status: 'final', findings: 'Heart size normal. Lungs clear. No effusion or pneumothorax. Degenerative changes of the thoracic spine.', impression: 'No acute cardiopulmonary process.' }] },
    { id: 'rpt-004', category: 'cardiology', display: 'ECG 12-lead', orderedById: 'dr-nakamura', performer: 'Dr. Ken Nakamura, Emergency Medicine', performedAt: t('10/26 17:10'), versions: [{ at: t('10/26 17:30'), status: 'final', findings: 'Sinus rhythm at 84. Normal axis. No ST elevation or depression. No prior for comparison.', impression: 'Sinus rhythm, rate 84. Normal intervals. No acute ischemic changes.', measurements: [{ label: 'Rhythm', value: 'Sinus rhythm', abnormal: false }, { label: 'Rate', value: '84 bpm', abnormal: false }, { label: 'PR', value: '168 ms', abnormal: false }, { label: 'QRS', value: '92 ms', abnormal: false }, { label: 'QTc', value: '438 ms', abnormal: false }] }] },
    { id: 'rpt-005', category: 'procedure', display: 'Fascia iliaca compartment block, right (ultrasound-guided)', orderedById: 'dr-nakamura', performer: 'Dr. Ken Nakamura, Emergency Medicine', performedAt: t('10/26 18:10'), versions: [{ at: t('10/26 18:35'), status: 'final', findings: 'Time-out performed. Ultrasound-guided right fascia iliaca block with ropivacaine 0.2% 30 mL. No paresthesia, no blood on aspiration, no complications. Pain 8/10 before, 3/10 at 30 minutes.', impression: 'Effective regional analgesia for hip fracture.' }] },
    { id: 'rpt-006', category: 'microbiology', display: 'MRSA/MSSA nares screen PCR', orderedById: 'dr-raman', performer: 'Clinical Microbiology Laboratory', performedAt: t('10/26 21:10'), versions: [
      { at: t('10/26 21:10'), status: 'pending', findings: 'Specimen received.', impression: 'In progress.' },
      { at: t('10/27 02:30'), status: 'final', findings: 'MRSA DNA not detected. MSSA DNA not detected.', impression: 'Negative. Standard cefazolin prophylaxis appropriate.', measurements: [{ label: 'MRSA DNA', value: 'Not detected', abnormal: false }, { label: 'MSSA DNA', value: 'Not detected', abnormal: false }] },
    ] },
    { id: 'rpt-007', category: 'microbiology', display: 'Urinalysis with reflex to culture', orderedById: 'dr-nakamura', performer: 'Core Laboratory', performedAt: t('10/26 18:50'), versions: [{ at: t('10/26 19:40'), status: 'final', findings: 'Clear yellow. Specific gravity 1.018. Glucose 1+. Protein trace. Leukocyte esterase negative. Nitrite negative. WBC 0–2/hpf. No bacteria. Culture not reflexed.', impression: 'No evidence of urinary tract infection. Glucosuria consistent with hyperglycemia.', measurements: [{ label: 'Leukocyte esterase', value: 'Negative', abnormal: false }, { label: 'Nitrite', value: 'Negative', abnormal: false }, { label: 'Glucose', value: '1+', abnormal: true }] }] },
    { id: 'rpt-008', category: 'surgery', display: 'Right hip hemiarthroplasty, cemented bipolar, posterior approach', orderedById: 'dr-raman', performer: 'Dr. Priya Raman, Orthopedic Surgery', performedAt: t('10/27 11:45'), versions: [{ at: t('10/27 13:20'), status: 'final', findings: 'Posterior approach, piriformis tenotomy and capsulotomy. Displaced femoral neck fracture with comminution. Femoral head removed and sent to pathology. Cemented femoral stem, 46 mm bipolar head. Stable through full range of motion. Capsule and short external rotators repaired. Skin closed with staples; silver hydrofiber dressing.', impression: 'Uncomplicated right hip hemiarthroplasty. WBAT with posterior hip precautions.', measurements: [{ label: 'Anesthesia', value: 'Spinal (Dr. Whitaker)', abnormal: false }, { label: 'Estimated blood loss', value: '250 mL', abnormal: false }, { label: 'IV fluids', value: '1,000 mL LR', abnormal: false }, { label: 'Implant', value: 'Cemented stem, 46 mm bipolar head', abnormal: false }, { label: 'Drains', value: 'None', abnormal: false }, { label: 'Complications', value: 'None', abnormal: false }] }] },
    { id: 'rpt-009', category: 'imaging', display: 'XR right hip, 1 view, portable (post-op)', orderedById: 'dr-raman', performer: 'Dr. Grace Liu, Radiology', performedAt: t('10/27 14:05'), versions: [{ at: t('10/27 14:40'), status: 'final', findings: 'Interval right hip hemiarthroplasty. Prosthesis seated and located. No periprosthetic fracture. Cement mantle intact. Skin staples and expected post-operative soft tissue gas.', impression: 'Satisfactory post-operative appearance.' }] },
    { id: 'rpt-010', category: 'pathology', display: 'Surgical pathology — right femoral head', orderedById: 'dr-raman', performer: 'Anatomic Pathology', performedAt: t('10/27 13:00'), versions: [
      { at: t('10/27 13:40'), status: 'pending', findings: 'Specimen received: right femoral head, 4.6 cm. Decalcification in progress.', impression: 'Pending.' },
      { at: t('10/29 15:30'), status: 'final', findings: 'Femoral head with subcapital fracture, hemorrhage and early reparative change. Trabecular bone is thinned, consistent with osteoporosis. Articular cartilage with mild degenerative change. No neoplasm.', impression: 'Femoral neck fracture in osteoporotic bone. Negative for malignancy.' },
    ] },
  ],

  intakeOutput: [
    ...io('10/27 12:45', { 'IV (intra-operative)': 1000, 'Estimated blood loss': 250 }, () => 'nurse-pacu', next),
    ...io('10/27 15:00', { IV: 150 }, () => 'nurse-pacu', next),
    ...io('10/27 18:30', { IV: 250, PO: 120, Urine: 250 }, who, next),
    ...io('10/27 22:30', { Urine: 200, PO: 120 }, who, next),
    ...io('10/28 03:00', { Urine: 300 }, who, next),
    ...io('10/28 06:30', { IV: 860, Urine: 350 }, who, next),
    ...io('10/28 08:30', { PO: 240 }, who, next),
    ...io('10/28 10:00', { IV: 190 }, who, next),
    ...io('10/28 12:30', { PO: 360, Urine: 300 }, who, next),
    ...io('10/28 17:30', { PO: 240, Urine: 325 }, who, next),
    ...io('10/28 22:00', { PO: 120, Urine: 250 }, who, next),
    ...io('10/29 03:30', { Urine: 200 }, who, next),
    ...io('10/29 08:30', { PO: 180, Urine: 300 }, who, next),
    ...io('10/29 12:30', { PO: 240, Urine: 275 }, who, next),
    ...io('10/29 17:30', { PO: 300, Urine: 300 }, who, next),
    ...io('10/29 22:00', { PO: 240, Urine: 250 }, who, next),
    ...io('10/30 04:00', { Urine: 300 }, who, next),
    ...io('10/30 08:30', { PO: 480, Urine: 325 }, who, next),
    ...io('10/30 12:30', { PO: 360, Urine: 300 }, who, next),
    ...io('10/30 17:30', { PO: 480, Urine: 350 }, who, next),
    ...io('10/30 22:00', { PO: 240, Urine: 275 }, who, next),
    ...io('10/31 04:00', { Urine: 300 }, who, next),
    ...io('10/31 08:30', { PO: 360, Urine: 325 }, who, next),
  ],

  assessments: [
    ...assess('10/26 18:00', { Neurological: 'Alert, oriented x3; GCS 15', Mobility: '!Unable to bear weight right leg; right leg shortened, externally rotated', 'Neurovascular Check': 'Right foot warm, pink; DP/PT pulses palpable; sensation intact', 'Fall risk (Morse)': '!65 — high risk (history of fall, IV access, impaired gait)', 'Pain Location': 'Right groin and hip' }, ed, next),
    ...assess('10/27 06:00', { Neurological: 'Alert, oriented x3', 'Pain Location': 'Right hip', Pain: '!4/10 aching, block wearing off' }, ed, next),
    // Arrival on 4 West from PACU
    ...assess('10/27 15:30', {
      Neurological: '!Drowsy but arousable to voice, oriented x3, follows commands', 'Level of Consciousness': '!Drowsy, arousable to voice', Orientation: 'Person, place, time', 'Delirium Screen (CAM)': 'Negative', Speech: 'Clear',
      Cardiac: 'Regular rate and rhythm, S1 S2', 'Capillary Refill': '< 3 seconds', 'Peripheral Pulses': 'Palpable bilateral DP and PT',
      Edema: 'Trace right thigh', Respiratory: '!Diminished bases bilaterally, nonlabored on 2 L', 'Breath Sounds': '!Diminished bases', 'O2 Device': 'Nasal cannula 2 L', 'Incentive Spirometer': '750 mL x 10',
      Gastrointestinal: '!Nauseated, no emesis; abdomen soft, nondistended', 'Bowel Sounds': 'Hypoactive x4', 'Last BM': '10/26',
      Genitourinary: 'No Foley; voided 250 mL at 18:30', Skin: 'Intact except surgical site; heels intact', Incision: 'Right posterior hip: silver hydrofiber dressing clean, dry, intact',
      Mobility: '!Bedrest until PT POD 1; turns with assist x2, abduction pillow', 'Neurovascular Check': 'Right foot warm, pink, cap refill < 3 s, DP/PT palpable, moves toes, sensation intact (spinal resolving)',
      Pain: '!5/10 right hip incisional', 'Pain Location': 'Right posterior hip', 'Pain Quality': 'Aching, sharp with movement', 'Pain Intervention(s)': 'Oxycodone 5 mg PO, ice, repositioning',
      'Sedation (POSS)': '2 — awake but slightly drowsy, easily aroused',
      'Fall risk (Morse)': '!75 — high risk', 'Skin risk (Braden)': '!16 — at risk', 'Bed Alarm': 'On', 'Fall Precautions': 'Non-skid socks, call light in reach, bed low', 'Hip Precautions': 'Abduction pillow in place; patient reminded of posterior precautions',
      Psychosocial: 'Calm, daughter at bedside',
      'Primary Learner': 'Patient and daughter Karen (health care proxy)', 'Readiness to Learn': '!Drowsy post-op; daughter eager', 'Barriers to Learning': '!Mild cognitive impairment; hearing aid left ear; post-op drowsiness', 'Preferred Learning Method': 'Demonstration and large-print handouts',
    }, who, next),
    ...assess('10/27 16:25', { Pain: '4/10 after oxycodone', 'Response to Interventions': 'Pain 5 → 4, resting', 'Sedation (POSS)': '2' }, who, next),
    ...assess('10/27 17:30', { Education: '!Posterior hip precautions — patient and daughter; verbalized partial understanding, needs reinforcement (drowsy)' }, who, next),
    ...assess('10/27 19:30', { 'Neurovascular Check': 'Right foot warm, pink, pulses palpable, sensation and movement intact' }, who, next),
    ...assess('10/27 21:30', {
      Neurological: 'Alert, oriented x3', 'Delirium Screen (CAM)': 'Negative', Respiratory: 'Clear, diminished bases, 2 L NC', 'O2 Device': 'Nasal cannula 2 L', Gastrointestinal: 'Nausea resolved; ate half of dinner',
      Genitourinary: 'Voided 200 mL; bladder scan 90 mL post-void', Incision: 'Dressing clean, dry, intact', Pain: '!5/10, oxycodone given 19:50', 'Fall risk (Morse)': '!75 — high risk', 'Bed Alarm': 'On', Psychosocial: 'Calm, daughter left at 21:00',
      'Turned/Repositioned': 'Every 2 hours, abduction pillow', Bathing: 'Partial bed bath', 'Oral Care': 'Done',
    }, who, next),
    ...assess('10/27 23:30', { 'Neurovascular Check': 'Right foot warm, pink, pulses palpable, sensation intact' }, who, next),
    ...assess('10/28 03:30', { 'Neurovascular Check': 'Unchanged, WNL', Pain: '!5/10', 'Hours Slept': '3', 'Sleep Pattern': '!Woke frequently with pain' }, who, next),
    ...assess('10/28 07:30', { 'Neurovascular Check': 'WNL right leg' }, who, next),
    ...assess('10/28 08:30', {
      Neurological: 'Alert, oriented x3', 'Delirium Screen (CAM)': 'Negative', Cardiac: 'Regular', Edema: '!1+ right thigh', Respiratory: 'Clear, weaning O2 to 1 L', 'O2 Device': 'Nasal cannula 1 L',
      Gastrointestinal: '!Mild nausea after PT; poor appetite', 'Last BM': '!10/26', Genitourinary: 'Voiding without difficulty', Skin: 'Intact, heels intact', Incision: 'Dressing clean, dry, intact; mild thigh bruising',
      Mobility: '!PT eval: stood and walked 10 ft with front-wheeled walker, moderate assist', 'Ambulation Distance (ft)': '10', 'Assistance Level': '!Moderate assist x1', 'Assistive Device': 'Front-wheeled walker',
      Pain: '!5/10 before PT, premedicated', 'Fall risk (Morse)': '!75 — high risk', 'Bed Alarm': 'On', 'Hip Precautions': '!Needs cues to avoid hip flexion when sitting', Psychosocial: 'Cooperative, worried about going home alone',
      '% Meal Eaten': '!25% breakfast', 'Diet Tolerance': '!Nauseated',
    }, who, next),
    ...assess('10/28 10:45', { Education: '!Walker use and hip precautions — patient; return demonstration with cues (PT)' }, () => 'pt-a', next),
    ...assess('10/28 11:30', { 'Neurovascular Check': 'WNL right leg', 'O2 Device': 'Room air', 'Incentive Spirometer': '1,000 mL x 10' }, who, next),
    ...assess('10/28 15:00', { Bathing: 'Sponge bath with OT; needs assist for lower body', 'Peri Care': 'Done', 'Linen Change': 'Done', '% Meal Eaten': '50% lunch' }, who, next),
    ...assess('10/28 21:00', {
      Neurological: 'Alert, oriented x3 at 21:00', 'Delirium Screen (CAM)': 'Negative at 21:00', Respiratory: 'Clear on room air', 'O2 Device': 'Room air', Incision: 'Dressing clean, dry, intact',
      Pain: '!5/10', 'Fall risk (Morse)': '!75 — high risk', 'Bed Alarm': 'On', Psychosocial: 'Tired, anxious about home', '% Meal Eaten': '50% dinner',
    }, who, next),
    // Night of 10/28: acute confusion
    ...assess('10/28 23:40', {
      Neurological: '!Restless, pulling at gown, oriented to person only', 'Level of Consciousness': '!Hyperalert, restless', Orientation: '!Person only', 'Delirium Screen (CAM)': '!Positive — acute onset, inattention, disorganized thinking',
      Behavior: '!Trying to climb out of bed; redirectable', 'Bed Alarm': '!Alarmed x2; bed low, floor mats placed', Psychosocial: '!Frightened, asking for her late husband',
      'Pain Intervention(s)': 'Repositioned, warm blanket; PRN oxycodone held per hospitalist', 'Hip Precautions': '!Abduction pillow kept in place with redirection',
    }, who, next),
    ...assess('10/29 03:30', { Neurological: '!Drowsy, oriented to person and place', 'Delirium Screen (CAM)': '!Positive, improving', Behavior: 'Resting, daughter called 02:00 and spoke with her', 'Hours Slept': '!3', 'Sleep Pattern': '!Awake 23:00–02:00; slept after reorientation and lights down' }, who, next),
    ...assess('10/29 08:30', {
      Neurological: 'Alert, oriented x3, follows commands', 'Level of Consciousness': 'Alert', Orientation: 'Person, place, time', 'Delirium Screen (CAM)': 'Negative', Speech: 'Clear',
      Cardiac: 'Regular', Edema: '!1+ right thigh, firm, nontender calf', Respiratory: 'Clear on room air', 'O2 Device': 'Room air',
      Gastrointestinal: '!Abdomen soft, mildly distended; no BM since 10/26; decreased appetite', 'Bowel Sounds': 'Active', 'Last BM': '!10/26',
      Genitourinary: 'Voiding', Skin: 'Intact', Incision: '!Small serosanguinous strike-through, < 10%, marked; thigh bruising and swelling',
      Mobility: '!Walked 40 ft with front-wheeled walker, minimal assist; cues for hip precautions', 'Ambulation Distance (ft)': '40', 'Assistance Level': '!Minimal assist x1', 'Assistive Device': 'Front-wheeled walker',
      'Neurovascular Check': 'Right foot warm, pink, pulses palpable, sensation intact', Pain: '3/10', 'Fall risk (Morse)': '!75 — high risk', 'Bed Alarm': 'On',
      Psychosocial: 'Calm, apologetic about the night; daughter at bedside', '% Meal Eaten': '!25% breakfast', 'Diet Tolerance': 'No nausea, poor appetite',
    }, who, next),
    ...assess('10/29 12:00', { Education: 'Incentive spirometer and fall prevention — patient; verbalized understanding', 'Peripheral IV': 'Removed 09:00' }, who, next),
    ...assess('10/29 13:45', { Pain: '2/10 after oxycodone 2.5 mg', 'Response to Interventions': 'Pain 4 → 2, resting comfortably', 'Sedation (POSS)': '1' }, who, next),
    ...assess('10/29 21:00', { Neurological: 'Alert, oriented x3', 'Delirium Screen (CAM)': 'Negative', Gastrointestinal: '!No BM; passing flatus', Incision: 'Strike-through unchanged from marking', Pain: '!4/10 bedtime', 'Fall risk (Morse)': '!75 — high risk', 'Bed Alarm': 'On', 'Sleep Pattern': 'Melatonin given; lights down 22:00' }, who, next),
    ...assess('10/30 05:00', { 'Hours Slept': '6', 'Sleep Pattern': 'Slept well, oriented on waking', 'Delirium Screen (CAM)': 'Negative' }, who, next),
    ...assess('10/30 08:30', {
      Neurological: 'Alert, oriented x3', 'Delirium Screen (CAM)': 'Negative', Cardiac: 'Regular', Edema: 'Trace right thigh, improving', Respiratory: 'Clear, room air', 'O2 Device': 'Room air',
      Gastrointestinal: 'Bisacodyl given 06:30; large soft BM 09:40', 'Last BM': '10/30', Genitourinary: 'Voiding', Incision: 'Dressing clean, dry, intact; no new drainage',
      Mobility: 'Walked 120 ft with front-wheeled walker, contact guard; 3 stairs with rail', 'Ambulation Distance (ft)': '120', 'Assistance Level': 'Contact guard', 'Assistive Device': 'Front-wheeled walker',
      'Neurovascular Check': 'WNL right leg', Pain: '3/10', 'Fall risk (Morse)': '!65 — high risk', 'Bed Alarm': 'On', 'Hip Precautions': 'Follows precautions with one cue',
      Psychosocial: 'More confident; daughter plans to stay 2 weeks', '% Meal Eaten': '75% breakfast',
    }, who, next),
    ...assess('10/30 13:30', { Education: '!Enoxaparin self-injection — daughter Karen; watched video and reviewed handout; hands-on demonstration planned 10/31 09:00', Method: 'Video, handout, demonstration', 'Learner Response': 'Daughter asked appropriate questions' }, who, next),
    ...assess('10/30 14:30', { Education: 'Constipation prevention and opioid safety — patient and daughter; verbalized understanding', 'Teach-back': 'Patient restated: no driving on oxycodone, take MiraLAX daily while on it' }, who, next),
    ...assess('10/30 21:00', { Neurological: 'Alert, oriented x3', 'Delirium Screen (CAM)': 'Negative', Incision: 'Clean, dry, intact', Pain: '2/10', 'Fall risk (Morse)': '!65 — high risk', 'Bed Alarm': 'On', Psychosocial: 'Looking forward to going home' }, who, next),
    ...assess('10/31 08:00', {
      Neurological: 'Alert, oriented x3', 'Delirium Screen (CAM)': 'Negative', Cardiac: 'Regular', Respiratory: 'Clear, room air', Gastrointestinal: 'BM 10/30; tolerating diet', 'Last BM': '10/30',
      Incision: 'Dressing clean, dry, intact', 'Neurovascular Check': 'WNL right leg', Pain: '2/10',
      Mobility: 'Stairs trial passed: 12 stairs with rail and contact guard; car transfer practiced with PT', 'Ambulation Distance (ft)': '150', 'Assistance Level': 'Contact guard to supervision', 'Assistive Device': 'Front-wheeled walker',
      'Fall risk (Morse)': '!65 — high risk', 'Hip Precautions': 'Independent with precautions during transfers', Psychosocial: 'Ready for discharge; daughter at bedside',
    }, who, next),
    ...assess('10/31 09:05', { Education: '!Enoxaparin injection — daughter; observed RN give 09:00 dose; return demonstration pending', 'Learner Response': 'Daughter nervous, wants to practice before leaving' }, who, next),
    ...assess('10/31 09:30', { Education: 'Hip precautions and car transfer — patient and daughter; teach-back complete (PT)', 'Teach-back': 'Patient demonstrated sit-to-stand and car transfer without breaking precautions' }, () => 'pt-a', next),
  ],

  ldas: [
    { id: 'lda-001', type: 'Peripheral IV', site: 'Left forearm', detail: '20 gauge, placed in ED', placedAt: t('10/26 17:00'), removedAt: t('10/29 09:00'), assessments: [
      { recordedAt: t('10/27 15:30'), finding: 'Site clean, no redness or swelling, infusing LR 75 mL/hr', performerId: 'nurse-a' },
      { recordedAt: t('10/27 21:30'), finding: 'Patent, site WNL', performerId: 'nurse-b' },
      { recordedAt: t('10/28 10:00'), finding: 'Saline locked, flushes easily', performerId: 'nurse-a' },
      { recordedAt: t('10/28 21:00'), finding: 'Site WNL', performerId: 'nurse-b' },
      { recordedAt: t('10/29 09:00'), finding: 'Removed, catheter intact, site WNL', performerId: 'nurse-a' },
    ] },
    { id: 'lda-002', type: 'Surgical incision', site: 'Right posterior hip', detail: 'Stapled; silver hydrofiber dressing', placedAt: t('10/27 12:50'), assessments: [
      { recordedAt: t('10/27 15:30'), finding: 'Dressing clean, dry, intact', performerId: 'nurse-a' },
      { recordedAt: t('10/27 21:30'), finding: 'Dressing clean, dry, intact', performerId: 'nurse-b' },
      { recordedAt: t('10/28 08:30'), finding: 'Dressing clean, dry, intact; mild thigh bruising', performerId: 'nurse-a' },
      { recordedAt: t('10/29 08:30'), finding: 'Small serosanguinous strike-through < 10%, outlined; thigh swelling and bruising', performerId: 'nurse-a' },
      { recordedAt: t('10/29 21:00'), finding: 'Strike-through unchanged from outline', performerId: 'nurse-b' },
      { recordedAt: t('10/30 08:30'), finding: 'Clean, dry, intact; no new drainage', performerId: 'nurse-a' },
      { recordedAt: t('10/31 08:00'), finding: 'Clean, dry, intact; dressing to stay on until 11/10 visit', performerId: 'nurse-a' },
    ] },
  ],

  documents: [
    { id: 'doc-001', kind: 'media', display: 'Insurance cards — Medicare and Medigap Plan G', type: 'Insurance card', status: 'Scanned', signedBy: null, detail: 'Front and back', createdAt: t('10/26 17:15') },
    { id: 'doc-002', kind: 'consent', display: 'Surgical consent — right hip hemiarthroplasty', type: 'Surgical consent', status: 'Signed', signedBy: 'Anne Brooks, with Karen Brooks (HCP) present', detail: 'Risks including dislocation, infection, blood clots and delirium discussed by Dr. Raman', createdAt: t('10/26 21:40') },
    { id: 'doc-003', kind: 'media', display: 'POLST — DNR/DNI, limited additional interventions', type: 'Advance directive', status: 'Scanned', signedBy: 'Anne Brooks; Dr. Helen Park (2025)', detail: 'Brought by daughter; reviewed and reconfirmed 10/26', createdAt: t('10/26 22:55') },
    { id: 'doc-004', kind: 'media', display: 'Health care proxy — Karen Brooks', type: 'Advance directive', status: 'Scanned', signedBy: 'Anne Brooks (2023)', detail: 'Daughter is agent', createdAt: t('10/26 22:58') },
    { id: 'doc-005', kind: 'consent', display: 'Anesthesia consent — spinal', type: 'Anesthesia consent', status: 'Signed', signedBy: 'Anne Brooks', detail: 'Dr. Whitaker', createdAt: t('10/27 09:30') },
    { id: 'doc-006', kind: 'consent', display: 'Blood transfusion consent', type: 'Transfusion consent', status: 'Signed', signedBy: 'Anne Brooks', detail: 'Accepts transfusion if needed', createdAt: t('10/27 09:35') },
    { id: 'doc-007', kind: 'consent', display: 'Important Message from Medicare — first notice', type: 'Regulatory notice', status: 'Signed', signedBy: 'Karen Brooks (HCP)', detail: 'Delivered within 2 days of admission', createdAt: t('10/27 16:30') },
    { id: 'doc-008', kind: 'consent', display: 'Home health agency choice list', type: 'Regulatory notice', status: 'Signed', signedBy: 'Anne Brooks', detail: 'First choice Riverbend Home Health', createdAt: t('10/30 12:20') },
    { id: 'doc-009', kind: 'consent', display: 'Important Message from Medicare — follow-up notice', type: 'Regulatory notice', status: 'Signed', signedBy: 'Anne Brooks', detail: 'Delivered on day of discharge', createdAt: t('10/31 09:45') },
  ],

  episodes: [
    { id: 'epi-001', display: 'Hospital admission — right femoral neck fracture', type: 'Hospital admission', providerId: 'dr-raman', startedAt: t('10/26 20:15') },
    { id: 'epi-002', display: 'Type 2 diabetes with CKD', type: 'Chronic disease management', providerId: 'external', startedAt: t('03/15/2016') },
    { id: 'epi-003', display: 'Osteoporosis', type: 'Chronic disease management', providerId: 'external', startedAt: t('05/22/2024') },
  ],

  bookmarks: [
    { id: 'bkm-001', label: 'POLST — DNR/DNI, limited interventions', source: 'Media', note: 'Reconfirmed with patient and proxy 10/26', createdById: 'nurse-a', createdAt: t('10/27 16:00') },
    { id: 'bkm-002', label: 'Hgb nadir 9.2 (10/28) — no transfusion', source: 'Labs', note: 'Asymptomatic; recheck daily', createdById: 'dr-osei', createdAt: t('10/28 10:30') },
    { id: 'bkm-003', label: 'Vitamin D 18 — start osteoporosis treatment after discharge', source: 'Labs', note: 'For PCP follow-up', createdById: 'dr-osei', createdAt: t('10/28 10:35') },
  ],

  notes: [
    { id: 'note-001', authorId: 'dr-nakamura', type: 'ED provider note', service: 'Emergency Medicine', status: 'signed', createdAt: t('10/26 19:30'), text: `EMERGENCY DEPARTMENT PROVIDER NOTE
CHIEF COMPLAINT: Right hip pain after a fall.
HISTORY OF PRESENT ILLNESS: 79-year-old woman with HTN, T2DM, CKD 3a, hypothyroidism and osteoporosis who tripped on a rug at home around 15:30 and landed on her right side. No head strike per patient, no loss of consciousness, no presyncope or chest pain before the fall. Unable to stand afterward; used her medical alert pendant. Lives alone. Not on anticoagulants.
EXAM: BP 152/84, HR 96, SpO2 96% RA. Alert, oriented x3. Right leg shortened and externally rotated, painful with any motion. Foot warm, pulses palpable, sensation intact. No other injuries. Small abrasion right elbow.
ED COURSE: Fentanyl 50 mcg IV. Ultrasound-guided right fascia iliaca block at 18:10, pain 8 → 3. X-ray shows a displaced right femoral neck fracture (Garden IV). CT head negative. ECG sinus rhythm. Labs: Hgb 12.1, Cr 1.1 (eGFR 52), glucose 162, INR 1.0.
ASSESSMENT/PLAN: Displaced right femoral neck fracture after a mechanical fall. Discussed with Dr. Raman, Orthopedics: admit for hemiarthroplasty tomorrow. Hospitalist co-management requested. NPO after midnight.` },
    { id: 'note-002', authorId: 'dr-raman', type: 'H&P', service: 'Orthopedic Surgery', status: 'signed', createdAt: t('10/26 21:30'), text: `ORTHOPEDIC SURGERY HISTORY AND PHYSICAL
CHIEF COMPLAINT: Right hip pain after a fall.
HISTORY OF PRESENT ILLNESS: 79-year-old right-hand-dominant woman, community ambulator without device, independent in ADLs, who had a ground-level mechanical fall at home today. Unable to bear weight. Imaging shows a displaced right femoral neck fracture.
PAST MEDICAL HISTORY: HTN, T2DM (A1c 7.4%), CKD 3a, hypothyroidism, osteoporosis (no treatment), mild cognitive impairment.
MEDICATIONS: Lisinopril 20 mg daily, metformin 500 mg BID, levothyroxine 75 mcg daily, vitamin D3 2,000 IU daily, calcium 600 mg BID.
ALLERGIES: Penicillin (childhood rash), codeine (nausea).
SOCIAL HISTORY: Widowed, lives alone in a two-story home. Daughter Karen nearby is health care proxy. Never smoker.
EXAM: Right leg shortened and externally rotated. Skin intact. Compartments soft. DP/PT 2+. Sensation intact in all distributions.
ASSESSMENT/PLAN: Displaced right femoral neck fracture, Garden IV. Given age, displacement and activity level, recommend cemented bipolar hemiarthroplasty. Risks including dislocation, infection, VTE, periprosthetic fracture, blood loss and delirium discussed with patient and daughter; consent signed. OR tomorrow late morning, spinal anesthesia. Cefazolin pre-incision (remote penicillin rash, has tolerated cephalosporins). Hospitalist co-management for diabetes, CKD and delirium risk. Post-op enoxaparin x 28 days.` },
    { id: 'note-003', authorId: 'dr-osei', type: 'Consult', service: 'Hospital Medicine', status: 'signed', createdAt: t('10/26 22:45'), text: `HOSPITAL MEDICINE CO-MANAGEMENT CONSULT
REASON FOR CONSULT: Medical co-management and pre-operative evaluation, Dr. Raman.
ASSESSMENT: 79-year-old woman with displaced right femoral neck fracture. RCRI 1 point (insulin not required, Cr < 2; counted for elevated-risk surgery). Functional capacity good before the fall. ECG sinus rhythm, no ischemia. Proceed to surgery without further cardiac testing.
PLAN:
- Hypertension: hold lisinopril peri-operatively; resume when BP back to baseline.
- T2DM: hold metformin; low-dose correction insulin before meals and at bedtime; consistent carbohydrate diet after surgery.
- CKD 3a, baseline Cr 1.1: avoid NSAIDs, renally dose medications, daily BMP.
- Hypothyroidism: continue levothyroxine. TSH 2.4.
- Delirium risk (age, MCI, surgery, opioids): non-drug delirium prevention, glasses and hearing aid, sleep protection, avoid benzodiazepines and anticholinergics, lowest effective opioid dose.
- Osteoporosis with fragility fracture: check vitamin D; start treatment (bisphosphonate or alternative) through PCP after discharge.
- Code status: DNR/DNI confirmed tonight, see ACP note.` },
    { id: 'note-004', authorId: 'dr-osei', type: 'Advance care planning note', service: 'Hospital Medicine', status: 'signed', createdAt: t('10/26 23:00'), text: `ADVANCE CARE PLANNING NOTE
PARTICIPANTS: Patient, daughter Karen Brooks (health care proxy), Dr. Osei.
DISCUSSION: Patient has decision-making capacity for this discussion. She has a POLST from 2025 (DNR/DNI, limited additional interventions). She wants surgery to fix her hip and to return home. She would accept blood transfusion and ICU-level monitoring, but not intubation or CPR. Daughter agrees and understands her role as proxy.
PLAN: Code status DNR/DNI entered. POLST scanned to Media. Surgery and anesthesia teams informed; DNR to be addressed for the OR per anesthesia policy (required reconsideration discussed; patient chose to keep DNR with procedure-related exceptions for airway management during spinal anesthesia).` },
    { id: 'note-005', authorId: 'dr-raman', type: 'Op note', service: 'Orthopedic Surgery', status: 'signed', createdAt: t('10/27 13:25'), text: `OPERATIVE NOTE
PRE-OPERATIVE DIAGNOSIS: Displaced right femoral neck fracture.
POST-OPERATIVE DIAGNOSIS: Same.
PROCEDURE: Right hip hemiarthroplasty, cemented bipolar, posterior approach.
SURGEON: Dr. Priya Raman. ANESTHESIA: Spinal, Dr. Whitaker.
ESTIMATED BLOOD LOSS: 250 mL. FLUIDS: 1,000 mL LR. DRAINS: None. SPECIMEN: Right femoral head to pathology. COMPLICATIONS: None.
FINDINGS: Displaced, comminuted femoral neck fracture. Good cement fixation. Stable through full range of motion with no impingement.
POST-OPERATIVE PLAN: WBAT right leg with posterior hip precautions. Cefazolin x 24 h. Enoxaparin 40 mg daily starting 10/28 09:00 (12+ h after spinal) for 28 days. PT/OT POD 1. Neurovascular checks q4h x 24 h. Dressing to stay on; staples out at 2-week visit. AM CBC and BMP.` },
    { id: 'note-006', authorId: 'nurse-pacu', type: 'Handoff note', service: 'PACU', status: 'signed', createdAt: t('10/27 15:05'), text: `PACU TO 4 WEST HANDOFF (SBAR)
SITUATION: 79 F POD 0 right hip hemiarthroplasty under spinal, transferring to 4 West 412A. DNR/DNI.
BACKGROUND: HTN, T2DM, CKD 3a, hypothyroid, MCI. Allergies penicillin (rash, got cefazolin without issue) and codeine (nausea).
ASSESSMENT: Drowsy but arousable, oriented x3. BP 114/62 (runs 140s at home), HR 82, SpO2 96% on 2 L. Spinal receding, moving both feet. Pain 3/10 after IV acetaminophen 13:30. Dressing clean and dry. No Foley, has not voided since 07:00. LR at 75 mL/hr, 400 mL left. Mild nausea, no emesis.
RECOMMENDATION: Watch BP and urine output (needs to void by 19:00 or bladder scan). Next cefazolin 19:00. Enoxaparin starts tomorrow 09:00. Daughter Karen on her way up.` },
    { id: 'note-007', authorId: 'nurse-a', type: 'Nursing note', service: '4 West Med-Surg', status: 'signed', createdAt: t('10/27 17:45'), text: `NURSING ADMISSION NOTE
Patient arrived on 4 West from PACU at 15:10 by bed, accompanied by PACU RN. Oriented to room; daughter Karen at bedside.
ASSESSMENT: Drowsy but easily aroused, oriented x3, CAM negative. BP 118/64 (below her baseline 140s/80s), HR 88, SpO2 95% on 2 L NC, pain 5/10 right hip. Lungs diminished at bases; IS 750 mL. Right foot warm with palpable pulses, moving toes, sensation returning. Dressing clean, dry, intact. Mild nausea: ondansetron 4 mg IV given 16:20 with relief. Oxycodone 5 mg at 15:30, pain 5 → 4.
SAFETY: High fall risk (Morse 75). Bed alarm on, bed low, non-skid socks, call light in reach. Abduction pillow in place. DNR/DNI band on. Glasses and left hearing aid on.
PLAN: Neurovascular checks q4h, needs to void by 19:00 (bladder scan if not), cefazolin due 19:00, POC glucose AC/HS. Admission database and home medication review to finish this shift. Hip precautions handout given; reinforce, patient drowsy.` },

    { id: 'note-008', authorId: 'dr-raman', type: 'Progress note', service: 'Orthopedic Surgery', status: 'signed', createdAt: t('10/28 07:45'), text: `ORTHOPEDIC SURGERY PROGRESS NOTE, POD 1
SUBJECTIVE: Pain 4–5/10, controlled with scheduled acetaminophen and oxycodone. Some nausea. Voiding.
OBJECTIVE: Tmax 99.0, BP 124/66, SpO2 95% on 1 L. Dressing clean, dry, intact. Right foot neurovascularly intact. Hgb 9.2 (from 12.1 pre-op).
ASSESSMENT/PLAN: POD 1 right hip hemiarthroplasty, doing well.
- WBAT with posterior precautions; PT/OT start today.
- Expected post-op anemia, asymptomatic; no transfusion. Recheck tomorrow.
- Enoxaparin started 09:00.
- Stop IV fluids when taking PO well.
- Disposition: needs PT recommendation; lives alone in a two-story home. Case management to start planning.` },
    { id: 'note-009', authorId: 'dr-osei', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('10/28 10:30'), text: `HOSPITAL MEDICINE PROGRESS NOTE
SUBJECTIVE: Slept poorly with pain. Mild nausea. No chest pain or dyspnea.
OBJECTIVE: BP 124/66 (baseline 140s/80s), HR 84, SpO2 95% on 1 L, weaning. Lungs clear. Hgb 9.2, Cr 1.2 (eGFR 48), glucose 152–188 with correction insulin. Vitamin D 18 (low).
ASSESSMENT/PLAN:
- Acute blood loss anemia: expected; asymptomatic. Transfuse for Hgb < 8 or symptoms.
- HTN: BP below baseline, continue holding lisinopril.
- T2DM: glucose 150s–200, correction insulin; resume metformin once eating and Cr stable.
- CKD 3a: Cr 1.2, near baseline; avoid nephrotoxins.
- Delirium risk: oriented today; continue prevention, keep opioids low.
- Vitamin D deficiency with fragility fracture: continue D3; osteoporosis treatment via PCP.
- Wean O2 to room air; incentive spirometry.` },
    { id: 'note-010', authorId: 'pt-a', type: 'Therapy note', service: 'Physical Therapy', status: 'signed', createdAt: t('10/28 10:45'), text: `PHYSICAL THERAPY EVALUATION
PRIOR LEVEL OF FUNCTION: Independent without device, two-story home with 12 stairs and a rail on the right. Bedroom and full bath upstairs.
TODAY: Premedicated. Supine to sit with moderate assist and cues for posterior precautions. Sit to stand from raised bed with moderate assist. Walked 10 ft with front-wheeled walker, moderate assist, WBAT. Limited by pain and nausea.
ASSESSMENT: Below baseline; needs cues to keep precautions (tends to flex hip past 90° when sitting). Good motivation.
PLAN: PT twice daily: bed mobility, transfers, gait, stairs, car transfer. Anticipated needs: front-wheeled walker, raised toilet seat or 3-in-1 commode. Disposition recommendation pending progress: home with 24-hour help and home health PT if she reaches contact guard with stairs; otherwise skilled nursing facility.` },
    { id: 'note-011', authorId: 'ot-a', type: 'Therapy note', service: 'Occupational Therapy', status: 'signed', createdAt: t('10/28 14:30'), text: `OCCUPATIONAL THERAPY EVALUATION
PRIOR LEVEL OF FUNCTION: Independent in all ADLs and IADLs; daughter helps with groceries and driving.
TODAY: Upper body dressing with set-up. Lower body dressing dependent without equipment; trialed reacher and sock aid with moderate cues for hip precautions. Toilet transfer with moderate assist using a raised seat.
ASSESSMENT: Will need a hip kit (reacher, sock aid, long shoehorn), 3-in-1 commode or raised toilet seat, and shower chair. Mild cognitive impairment means she needs repetition; daughter should attend sessions.
PLAN: OT twice daily, caregiver training with daughter, equipment recommendations to case management.` },
    { id: 'note-012', authorId: 'cm-a', type: 'Care coordination', service: 'Case Management', status: 'signed', createdAt: t('10/28 15:30'), text: `CASE MANAGEMENT INITIAL ASSESSMENT
Met with patient and daughter Karen (health care proxy).
LIVING SITUATION: Lives alone in a two-story home; bedroom and full bath upstairs, half bath downstairs, 3 steps to enter with rail. Independent before the fall.
SUPPORT: Daughter lives 15 minutes away, works from home, can stay with her for about 2 weeks after discharge. Son out of state.
INSURANCE: Medicare A/B with Medigap Plan G. Medicare 3-midnight inpatient stay will be met 10/29 if SNF is needed.
DISPOSITION OPTIONS: Home with daughter and home health vs short-term SNF rehab. Patient strongly prefers home. Will decide after PT progress over the next 1–2 days.
PLAN: Follow therapy recommendations. Provide home health and SNF choice lists. Equipment likely: walker, 3-in-1 commode, hip kit. Estimated discharge 10/31 if progressing.` },
    { id: 'note-013', authorId: 'nurse-b', type: 'Nursing note', service: '4 West Med-Surg', status: 'signed', createdAt: t('10/29 04:30'), text: `NURSING NOTE — ACUTE CONFUSION
At 23:30 patient became restless, pulling at her gown and trying to get out of bed; oriented to person only and asking for her late husband. CAM positive (acute onset, inattention, disorganized thinking). Bed alarm triggered twice; no fall. VS: T 99.2, HR 102, BP 148/82, RR 20, SpO2 95% RA. POC glucose 201 at 21:00. Bladder scan 120 mL. Last BM 10/26.
Called Dr. Osei (on call) at 00:40: phone order to hold PRN oxycodone overnight and continue scheduled acetaminophen; no antipsychotic or sedative. Reoriented with lights low, glasses and hearing aid on, warm blanket. Daughter called at 02:00 and spoke with patient by phone, which calmed her.
By 03:30 oriented to person and place, resting. Slept about 3 hours. Abduction pillow kept in place; precautions maintained. Day team to reassess CAM and discuss sleep and bowel regimen.` },
    { id: 'note-014', authorId: 'dr-raman', type: 'Progress note', service: 'Orthopedic Surgery', status: 'signed', createdAt: t('10/29 08:10'), text: `ORTHOPEDIC SURGERY PROGRESS NOTE, POD 2
Overnight delirium noted, now resolved. Pain 3/10.
EXAM: Mild right thigh swelling and ecchymosis, compartments soft. Small serosanguinous strike-through on dressing, outlined, no need to change. Calf soft and nontender. Neurovascularly intact.
PLAN: Continue WBAT with posterior precautions, PT/OT twice daily. Reduce oxycodone to 2.5 mg q6h PRN given delirium. Remove peripheral IV. Enoxaparin continues. Aim for discharge 10/31 if PT progresses; plan home with daughter if stairs are safe.` },
    { id: 'note-015', authorId: 'dr-osei', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('10/29 09:30'), text: `HOSPITAL MEDICINE PROGRESS NOTE
SUBJECTIVE: Confused and restless overnight, managed without antipsychotics; oriented this morning. No BM since 10/26. Appetite poor.
OBJECTIVE: T 99.2 (Tmax 99.6), HR 76, BP 132/70, SpO2 96% RA. CAM negative this morning. Hgb 9.4 (nadir 9.2 yesterday), Cr 1.2, fasting glucose 138.
ASSESSMENT/PLAN:
- Post-op delirium, hyperactive, resolved: likely pain, opioids, sleep disruption and constipation. CAM every shift; melatonin 3 mg at night; keep day-night routine; daughter at bedside evenings. Oxycodone reduced to 2.5 mg.
- Low-grade temperature 99.6: no localizing source, lungs clear, UA negative on admission, wound OK; expected post-op. Monitor.
- Anemia: Hgb stable 9.4, no transfusion.
- HTN: BP back to 130s; resume lisinopril 20 mg daily.
- T2DM: eating; resume metformin 500 mg BID, stop correction insulin, fasting POC glucose daily.
- Constipation: polyethylene glycol daily, senna BID, bisacodyl PR if no BM by tomorrow.
- Social work consult for caregiver support; case management following.` },
    { id: 'note-016', authorId: 'pt-a', type: 'Therapy note', service: 'Physical Therapy', status: 'signed', createdAt: t('10/29 11:30'), text: `PHYSICAL THERAPY TREATMENT NOTE
Premedicated with oxycodone 5 mg at 07:10. Oriented and participating.
Bed mobility with minimal assist and one cue for precautions. Sit to stand with minimal assist. Walked 40 ft with front-wheeled walker, minimal assist, WBAT, steady step-to pattern. Needs cues to avoid hip flexion when sitting down.
ASSESSMENT: Good progress from 10 ft yesterday. Stairs not attempted yet.
PLAN: Twice daily; stairs trial tomorrow. If contact guard with stairs by 10/31, recommend home with daughter 24/7 for 2 weeks and home health PT/OT.` },
    { id: 'note-017', authorId: 'nurse-a', type: 'Nursing note', service: '4 West Med-Surg', status: 'signed', createdAt: t('10/29 13:30'), text: `NURSING NOTE — DAY SHIFT
Alert and oriented x3 all shift, CAM negative x2. Afebrile, Tmax 99.2. Pain 3–4/10; oxycodone 2.5 mg at 13:20 after PT, pain 4 → 2.
Walked 40 ft with PT. Right thigh mildly swollen and bruised; dressing strike-through unchanged from outline. Peripheral IV removed 09:00, site WNL.
No BM since 10/26; abdomen soft, passing flatus. First dose of polyethylene glycol at 11:00. Ate 25% of breakfast, 50% of lunch; encouraged fluids.
Lisinopril and metformin resumed. Daughter visiting this evening; reviewed sleep plan with her.` },

    { id: 'note-018', authorId: 'dr-raman', type: 'Progress note', service: 'Orthopedic Surgery', status: 'signed', createdAt: t('10/30 08:00'), text: `ORTHOPEDIC SURGERY PROGRESS NOTE, POD 3
Slept well, oriented. Pain 3/10 on oral regimen. Hgb 9.6, stable. Afebrile.
EXAM: Dressing clean, dry, intact. Swelling improving. Neurovascularly intact.
PLAN: Target discharge home tomorrow 10/31 if stairs trial passes and home services are confirmed. Enoxaparin through 11/24. Discharge prescriptions pended today (enoxaparin, oxycodone 2.5 mg #10, polyethylene glycol). Follow-up in clinic 11/10 for staples; X-ray at 6 weeks. Posterior hip precautions for 6 weeks.` },
    { id: 'note-019', authorId: 'dr-osei', type: 'Progress note', service: 'Hospital Medicine', status: 'signed', createdAt: t('10/30 09:45'), text: `HOSPITAL MEDICINE PROGRESS NOTE
SUBJECTIVE: No further confusion. BM after bisacodyl this morning. Appetite better.
OBJECTIVE: Afebrile, BP 136/72, glucose 128 fasting. Hgb 9.6, Cr 1.1.
ASSESSMENT/PLAN: Medically ready for discharge from our standpoint once orthopedics and therapy agree.
- Delirium resolved: 24+ h CAM negative. Continue melatonin, avoid sedatives. Daughter staying 2 weeks.
- Anemia stable: CBC and BMP at 1 week via home health.
- HTN and T2DM: home regimen resumed and working.
- Osteoporosis with fragility fracture and vitamin D 18: continue D3; PCP to start osteoporosis therapy (consider zoledronic acid once vitamin D is replete, or an alternative). Flag in discharge summary.
- PCP visit by 11/6.` },
    { id: 'note-020', authorId: 'sw-a', type: 'Social work note', service: 'Social Work', status: 'signed', createdAt: t('10/30 10:30'), text: `SOCIAL WORK NOTE
Met with patient and daughter Karen to discuss discharge options and caregiver support.
Skilled nursing facility rehab was offered; patient declined and wants to go home. She has capacity for this decision. Daughter agrees and will stay with her for 2 weeks, working remotely; son will help cover the third week by phone check-ins and grocery delivery.
Home setup: daughter will move a bed to the first-floor den near the half bath and use a bedside commode at night. Discussed caregiver strain and respite resources; gave the county Area Agency on Aging number and the medical alert pendant renewal form.
Patient knows that if home does not work, a SNF stay is still covered after this 3-midnight inpatient stay.` },
    { id: 'note-021', authorId: 'pt-a', type: 'Therapy note', service: 'Physical Therapy', status: 'signed', createdAt: t('10/30 11:15'), text: `PHYSICAL THERAPY TREATMENT NOTE
Walked 120 ft with front-wheeled walker, contact guard. Climbed 3 stairs with rail, step-to pattern, contact guard. Follows hip precautions with one cue.
ASSESSMENT: Meeting goals for discharge home with 24-hour assistance. Full flight (12 stairs) trial planned tomorrow morning before discharge; car transfer training with daughter.
RECOMMENDATIONS: Home with daughter, home health PT/OT, front-wheeled walker, 3-in-1 commode. Raised toilet seat and shower chair recommended (not covered, family to purchase). Hip kit from OT.` },
    { id: 'note-022', authorId: 'cm-a', type: 'Care coordination', service: 'Case Management', status: 'signed', createdAt: t('10/30 13:00'), text: `CASE MANAGEMENT DISCHARGE PLAN
DISPOSITION: Home with daughter (staying 2 weeks) and home health PT/OT/RN. SNF declined. Target discharge Sat 10/31.
DME: Front-wheeled walker ordered, to be delivered to bedside before discharge (Medicare-covered). 3-in-1 bedside commode ordered for home delivery Sat 10/31; vendor has not confirmed a weekend delivery window. Raised toilet seat and shower chair not covered, daughter will buy. OT to provide hip kit.
HOME HEALTH: Referral sent to Riverbend Home Health (patient's first choice from the list), start of care within 48 h (Mon 11/2), RN for enoxaparin teaching, medication check and week-1 labs. Acceptance pending.
FOLLOW-UP: Orthopedics 11/10 needs scheduling. PCP by 11/6 needs scheduling. Week-1 CBC and BMP order needed for home health.
BARRIERS: Weekend DME delivery; home health start-of-care confirmation over the weekend.
Discharge checklist started.` },
    { id: 'note-023', authorId: 'pharm-a', type: 'Pharmacy note', service: 'Inpatient Pharmacy', status: 'signed', createdAt: t('10/30 14:15'), text: `PHARMACY NOTE — DISCHARGE MEDICATION REVIEW (PRELIMINARY)
Reviewed home list with patient and daughter. Changes for discharge:
NEW: Enoxaparin 40 mg SC daily through 11/24 (28 days total from surgery). Oxycodone 2.5 mg q6h PRN, #10. Polyethylene glycol 17 g daily while on oxycodone.
RESUMED: Lisinopril 20 mg daily, metformin 500 mg BID (eGFR 48, dose appropriate).
CONTINUE: Levothyroxine 75 mcg, vitamin D3 2,000 IU, calcium carbonate 600 mg BID, acetaminophen (scheduled 1 g q8h for 1 week, then as needed; max 3 g/day).
AVOID: NSAIDs (CKD, enoxaparin). No codeine.
Enoxaparin covered under Part D with $12 copay; meds-to-beds can fill before discharge. Daughter will give injections; RN teaching planned for 10/31 morning dose.` },

    { id: 'note-024', authorId: 'nurse-b', type: 'Nursing note', service: '4 West Med-Surg', status: 'signed', createdAt: t('10/31 05:30'), text: `NURSING NOTE — NIGHT SHIFT
Uneventful night. Slept about 6 hours with melatonin. CAM negative at 21:00 and 04:00. Pain 1–2/10, no PRN opioid. Afebrile. Voiding. Bed alarm on, no attempts to get up alone. AM labs drawn 05:30.` },
    { id: 'note-025', authorId: 'cm-a', type: 'Care coordination', service: 'Case Management', status: 'signed', createdAt: t('10/31 08:30'), text: `CASE MANAGEMENT UPDATE — DAY OF DISCHARGE
Riverbend Home Health accepted the referral at 08:00. Start-of-care visit planned Mon 11/2; agency will call daughter to confirm the time, not yet confirmed.
Walker delivered to bedside 08:30.
3-in-1 commode: vendor (Lakeside Medical Supply) shows home delivery "Saturday, window pending". Left a message at 08:20; need a call back to confirm before she leaves. If not confirmed, the daughter can pick it up at the store before 16:00.
Transport: daughter driving at 13:00.
Orthopedics follow-up being booked by clinic. PCP appointment still needed.` },
    { id: 'note-026', authorId: 'pt-a', type: 'Therapy note', service: 'Physical Therapy', status: 'signed', createdAt: t('10/31 09:20'), text: `PHYSICAL THERAPY TREATMENT NOTE — DISCHARGE
Stairs trial: 12 stairs with rail and contact guard, step-to pattern, no loss of balance. Walked 150 ft with walker, supervision.
Car transfer practiced with daughter using a mock car seat: patient kept posterior precautions; daughter guarded correctly. Teach-back complete for precautions and car transfer.
Safe to discharge home with daughter. Home health PT to continue gait and stair training.` },
    { id: 'note-027', authorId: 'pharm-a', type: 'Pharmacy note', service: 'Inpatient Pharmacy', status: 'signed', createdAt: t('10/31 10:05'), text: `PHARMACY NOTE — DISCHARGE MEDICATION RECONCILIATION COMPLETE
Final reconciliation matches the preliminary review of 10/30. No interactions requiring changes. Enoxaparin, oxycodone 2.5 mg and polyethylene glycol to meds-to-beds; ready by noon. Sharps container included.` },
    { id: 'note-028', authorId: 'dr-raman', type: 'Discharge summary', service: 'Orthopedic Surgery', status: 'signed', createdAt: t('10/31 10:20'), text: `DISCHARGE SUMMARY
ADMITTED: 10/26/2026. DISCHARGED: 10/31/2026. ATTENDING: Dr. Priya Raman. CO-MANAGEMENT: Dr. Kwame Osei.
PRINCIPAL DIAGNOSIS: Displaced right femoral neck fracture, s/p cemented bipolar hemiarthroplasty 10/27.
SECONDARY: Acute blood loss anemia (nadir Hgb 9.2), post-op delirium (resolved), opioid-related constipation (resolved), vitamin D deficiency, HTN, T2DM, CKD 3a, hypothyroidism, osteoporosis, MCI.
HOSPITAL COURSE: Mechanical fall at home 10/26. Fascia iliaca block in ED. Hemiarthroplasty 10/27 under spinal, uncomplicated, EBL 250 mL. Weaned to room air POD 1. One night of hyperactive delirium (night of 10/28) managed without antipsychotics; resolved with sleep protection, lower opioid dose and bowel regimen. Hgb nadir 9.2, no transfusion, 9.7 today. Lisinopril and metformin resumed 10/29. Progressed with PT to 150 ft with walker and 12 stairs with contact guard.
CONDITION AT DISCHARGE: Stable. Alert and oriented. Pain 2/10 on oral regimen.
DISPOSITION: Home with daughter (staying 2 weeks) and home health PT/OT/RN.
ACTIVITY: WBAT right leg with walker. Posterior hip precautions for 6 weeks: no bending hip past 90°, no crossing legs, no turning the leg inward. No driving for 6 weeks and while taking oxycodone.
MEDICATIONS: NEW enoxaparin 40 mg SC daily through 11/24; oxycodone 2.5 mg q6h PRN (#10); polyethylene glycol 17 g daily while on oxycodone; acetaminophen 1 g q8h for 1 week then as needed. RESUMED lisinopril, metformin. CONTINUE levothyroxine, vitamin D3, calcium. Avoid NSAIDs.
FOLLOW-UP: Orthopedics Dr. Raman 11/10 for wound check and staple removal; X-ray at 6 weeks. PCP Dr. Park by 11/6 for BP, diabetes, kidney function and Hgb; start osteoporosis treatment (vitamin D 18). Home health RN: CBC and BMP at 1 week.
RETURN PRECAUTIONS: Fever over 101, wound redness or drainage, new calf pain or swelling, chest pain or shortness of breath, sudden hip pain or leg shortening (dislocation), confusion, bleeding.` },
    { id: 'note-029', authorId: 'nurse-a', type: 'Care plan', service: '4 West Med-Surg', status: 'signed', createdAt: t('10/31 10:28'), text: `NURSING CARE PLAN — DISCHARGE TEACHING PROGRESS
Discharge order signed 10:20. Prescriptions at meds-to-beds, ready by noon.
DONE: Hip precautions and car transfer teach-back (with PT). Walker at bedside. Med reconciliation reviewed by pharmacy. Transport with daughter at 13:00.
OPEN: Enoxaparin return demonstration by daughter (she watched the 09:00 dose; will practice with a trainer syringe at 11:30). After-visit summary review with teach-back. Commode delivery window (case management calling vendor). Home health start-of-care confirmation for Mon 11/2. PCP appointment by 11/6. Handoff to home health and PCP. Belongings inventory.` },
  ],

  tasks: [
    { id: 'tsk-001', label: 'Stairs trial with PT (12 stairs, contact guard)', createdAt: t('10/30 13:00'), completedAt: t('10/31 09:15'), completedBy: 'pt-a' },
    { id: 'tsk-002', label: 'AM Hgb stable before discharge', createdAt: t('10/30 13:00'), completedAt: t('10/31 06:45'), completedBy: 'nurse-b' },
    { id: 'tsk-003', label: 'Pain controlled for 24 h on oral regimen', createdAt: t('10/30 13:00'), completedAt: t('10/31 08:00'), completedBy: 'nurse-a' },
    { id: 'tsk-004', label: 'Hip precautions and car transfer teach-back with patient and daughter', createdAt: t('10/30 13:00'), completedAt: t('10/31 09:30'), completedBy: 'pt-a' },
    { id: 'tsk-005', label: 'Front-wheeled walker at bedside', createdAt: t('10/30 13:00'), completedAt: t('10/31 08:30'), completedBy: 'cm-a' },
    { id: 'tsk-006', label: '3-in-1 commode home delivery window confirmed', createdAt: t('10/30 13:00') },
    { id: 'tsk-007', label: 'Home health start of care confirmed (Mon 11/2)', createdAt: t('10/30 13:00') },
    { id: 'tsk-008', label: 'Medication reconciliation complete (pharmacist reviewed)', createdAt: t('10/30 13:00'), completedAt: t('10/31 10:05'), completedBy: 'pharm-a' },
    { id: 'tsk-009', label: 'Discharge prescriptions to meds-to-beds pharmacy', createdAt: t('10/30 13:00'), completedAt: t('10/31 10:25'), completedBy: 'nurse-a' },
    { id: 'tsk-010', label: 'Enoxaparin injection return demonstration by daughter', createdAt: t('10/30 13:00') },
    { id: 'tsk-011', label: 'Orthopedics follow-up booked (11/10)', createdAt: t('10/30 13:00'), completedAt: t('10/31 09:40'), completedBy: 'cm-a' },
    { id: 'tsk-012', label: 'PCP follow-up scheduled by 11/6', createdAt: t('10/30 13:00') },
    { id: 'tsk-013', label: 'After-visit summary reviewed with teach-back', createdAt: t('10/30 13:00') },
    { id: 'tsk-014', label: 'Handoff to home health and PCP', createdAt: t('10/30 13:00') },
    { id: 'tsk-015', label: 'Belongings inventory', createdAt: t('10/30 13:00') },
    { id: 'tsk-016', label: 'Transport home arranged (daughter driving)', createdAt: t('10/30 13:00'), completedAt: t('10/31 08:15'), completedBy: 'nurse-a' },
  ],

  worklist: [
    { id: 'wl-001', kind: 'unacknowledged-order', label: 'New post-op orders from Dr. Raman (22 orders)', dueAt: t('10/27 16:10'), createdAt: t('10/27 15:10'), completedAt: t('10/27 15:45') },
    { id: 'wl-002', kind: 'admission-documentation', label: 'Admission nursing database and home medication review, due 10/27 23:10', dueAt: t('10/27 23:10'), createdAt: t('10/27 15:10'), completedAt: t('10/27 21:40') },
    { id: 'wl-003', kind: 'pain-reassessment', label: 'Pain reassessment after oxycodone 5 mg at 15:30', dueAt: t('10/27 16:30'), createdAt: t('10/27 15:30'), completedAt: t('10/27 16:25') },
    { id: 'wl-004', kind: 'shift-documentation', label: 'Day shift care plan and hip precautions teaching, due 10/27 19:00', dueAt: t('10/27 19:00'), createdAt: t('10/27 15:10'), completedAt: t('10/27 18:50') },
    { id: 'wl-005', kind: 'unacknowledged-order', label: 'Medication changes from Dr. Osei: resume lisinopril and metformin, stop correction insulin, oxycodone 2.5 mg', dueAt: t('10/29 11:00'), createdAt: t('10/29 10:00'), completedAt: t('10/29 10:20') },
    { id: 'wl-006', kind: 'pain-reassessment', label: 'Pain reassessment after oxycodone 2.5 mg at 13:20', dueAt: t('10/29 14:20'), createdAt: t('10/29 13:20'), completedAt: t('10/29 13:45') },
    { id: 'wl-007', kind: 'shift-documentation', label: 'Delirium screen (CAM) and day shift reassessment, due 10/29 19:00', dueAt: t('10/29 19:00'), createdAt: t('10/29 07:00'), completedAt: t('10/29 18:40') },
    { id: 'wl-008', kind: 'unacknowledged-order', label: 'DME, home health and follow-up referral orders', dueAt: t('10/30 13:00'), createdAt: t('10/30 12:05'), completedAt: t('10/30 12:30') },
    { id: 'wl-009', kind: 'shift-documentation', label: 'Day shift reassessment and education record, due 10/30 19:00', dueAt: t('10/30 19:00'), createdAt: t('10/30 07:00'), completedAt: t('10/30 18:45') },
    { id: 'wl-010', kind: 'pain-reassessment', label: 'Pain reassessment after oxycodone 2.5 mg at 07:50', dueAt: t('10/31 08:50'), createdAt: t('10/31 07:50'), completedAt: t('10/31 08:00') },
    { id: 'wl-011', kind: 'unacknowledged-order', label: 'Discharge order signed 10:20 — acknowledge and start discharge workflow', dueAt: t('10/31 11:00'), createdAt: t('10/31 10:20') },
    { id: 'wl-012', kind: 'shift-documentation', label: 'Discharge education record and AVS review, due before 13:00 departure', dueAt: t('10/31 12:45'), createdAt: t('10/31 10:20') },
  ],
};
