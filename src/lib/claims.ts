import { DEMO_AS_OF, getAsOf, parseIsoDate } from "./format";
import type { Claim } from "./types";

export const DEMO_CARRIER = "Northline Indemnity";
export const DEMO_POLICY = "NI-77301";

export const claims: Claim[] = [
  {
    id: "CLM-18442",
    insured: "Priya Raman",
    line: "Auto",
    lossDate: "2026-06-02",
    statuteYears: 3,
    jurisdiction: "Desk model",
    paidIndemnity: 6420,
    paidAlae: 180,
    deductibleApplies: true,
    deductibleAmount: 500,
    scene: "Rear-end on I-880 south, Oakland, in afternoon traffic.",
    account:
      "The insured stopped for traffic. Dana Ruiz, in a 2019 Civic, struck the rear bumper. The highway patrol cited Ruiz for following too closely. Ruiz told the officer she had looked down at a phone. A following driver, Ellen Cho, gave a statement that matches the insured. Photos show a square rear impact and no side damage.",
    notes:
      "The insured stopped for traffic. Dana Ruiz, in a 2019 Civic, struck the rear bumper. The highway patrol cited Ruiz for following too closely. Ruiz told the officer she had looked down at a phone. A following driver, Ellen Cho, gave a statement that matches the insured. Photos show a square rear impact and no side damage.",
    adverseName: "Dana Ruiz",
    adverseCarrier: "Harbor Mutual",
    adversePolicy: "HM-441290",
    signals: {
      citation: true,
      impactConsistent: true,
      insuredStatement: true,
      adverseAdmission: true,
      witness: true,
      wordVsWord: false,
      contractualIndemnity: false,
    },
    evidence: [
      { label: "Police report", present: true, note: "CHP, following too closely.", quote: "CHP narrative: Ruiz cited for following too closely on I-880 south." },
      { label: "Citation", present: true, note: "Issued to Dana Ruiz.", quote: "Citation issued to Dana Ruiz, following too closely." },
      { label: "Photos", present: true, note: "Square rear impact.", quote: "Photo log: square rear impact, no side damage." },
      { label: "Insured statement", present: true, note: "On the file.", quote: "Insured: I stopped for traffic and was struck from behind." },
      { label: "Admission", present: true, note: "Phone, told to the officer.", quote: "Ruiz told the officer she had looked down at a phone." },
      { label: "Witness", present: true, note: "Ellen Cho.", quote: "Ellen Cho: the Civic hit the stopped car in front of me." },
      { label: "Adverse carrier", present: true, note: "Harbor Mutual.", quote: "Harbor Mutual policy HM-441290 is on the file." },
      { label: "Proof of payment", present: true, note: "Indemnity issued.", quote: "Indemnity of $6,420.00 issued to Priya Raman." },
    ],
  },
  {
    id: "CLM-19007",
    insured: "Owen Clarke",
    line: "Auto",
    lossDate: "2026-09-18",
    statuteYears: 3,
    jurisdiction: "Desk model",
    paidIndemnity: 2150,
    paidAlae: 0,
    deductibleApplies: true,
    deductibleAmount: 500,
    scene: "Parking lot on Grand Avenue. A door opened into the insured's left front door.",
    account:
      "Marcus Ellison admitted he opened his door without looking. Police did not respond; it is a private lot. A shopper, Nina Patel, saw the door open into the car. Photos show a door-edge crease and nothing else.",
    notes:
      "Marcus Ellison admitted he opened his door without looking. Police did not respond; it is a private lot. A shopper, Nina Patel, saw the door open into the car. Photos show a door-edge crease and nothing else. Ellison gave a name and a phone number. He would not name his carrier.",
    adverseName: "Marcus Ellison",
    adverseCarrier: null,
    adversePolicy: null,
    signals: {
      citation: false,
      impactConsistent: true,
      insuredStatement: true,
      adverseAdmission: true,
      witness: true,
      wordVsWord: false,
      contractualIndemnity: false,
    },
    evidence: [
      { label: "Police report", present: false, note: "No response. Private lot.", quote: "No police response. Private lot on Grand Avenue." },
      { label: "Photos", present: true, note: "Door-edge crease.", quote: "Photo log: door-edge crease on the left front door." },
      { label: "Insured statement", present: true, note: "On the file.", quote: "Insured: a door opened into my left front door." },
      { label: "Admission", present: true, note: "Ellison, at the scene.", quote: "Marcus Ellison: I opened the door without looking." },
      { label: "Witness", present: true, note: "Nina Patel.", quote: "Nina Patel: I saw the door open into the car." },
      { label: "Adverse carrier", present: false, note: "Asked. Not given.", quote: "Ellison would not name his carrier." },
      { label: "Proof of payment", present: true, note: "Indemnity issued.", quote: "Indemnity of $2,150.00 issued to Owen Clarke." },
    ],
  },
  {
    id: "CLM-20115",
    insured: "Andre Wallace",
    line: "Auto",
    lossDate: "2024-01-02",
    statuteYears: 3,
    jurisdiction: "Desk model",
    paidIndemnity: 9860,
    paidAlae: 410,
    deductibleApplies: true,
    deductibleAmount: 1000,
    scene: "Market and 4th. The other driver turned left across the insured's path.",
    account:
      "Camille Brooks turned left on a solid red arrow. Police cited her. The insured's statement and a bus-stop witness, Jordan Hale, agree she entered after the arrow. Photos show front-left damage on the insured's car and front-end damage on hers.",
    notes:
      "Camille Brooks turned left on a solid red arrow. Police cited her. The insured's statement and a bus-stop witness, Jordan Hale, agree she entered after the arrow. Photos show front-left damage on the insured's car and front-end damage on hers. She is insured with Pinnacle Auto.",
    adverseName: "Camille Brooks",
    adverseCarrier: "Pinnacle Auto",
    adversePolicy: "PA-908811",
    signals: {
      citation: true,
      impactConsistent: true,
      insuredStatement: true,
      adverseAdmission: false,
      witness: true,
      wordVsWord: false,
      contractualIndemnity: false,
    },
    evidence: [
      { label: "Police report", present: true, note: "Left turn on a red arrow.", quote: "Police: Brooks turned left on a solid red arrow at Market and 4th." },
      { label: "Citation", present: true, note: "Issued to Camille Brooks.", quote: "Citation issued to Camille Brooks." },
      { label: "Photos", present: true, note: "Front-left and front-end.", quote: "Photo log: front-left damage on the insured, front-end on Brooks." },
      { label: "Insured statement", present: true, note: "On the file.", quote: "Insured: she entered after the arrow." },
      { label: "Witness", present: true, note: "Jordan Hale.", quote: "Jordan Hale: she entered after the arrow." },
      { label: "Adverse carrier", present: true, note: "Pinnacle Auto.", quote: "Pinnacle Auto policy PA-908811 is on the file." },
      { label: "Proof of payment", present: true, note: "Indemnity issued.", quote: "Indemnity of $9,860.00 issued to Andre Wallace." },
    ],
  },
  {
    id: "CLM-19550",
    insured: "Northwharf Retail LLC",
    line: "Commercial",
    lossDate: "2026-05-20",
    statuteYears: 3,
    jurisdiction: "Desk model",
    paidIndemnity: 28400,
    paidAlae: 1200,
    deductibleApplies: true,
    deductibleAmount: 2500,
    scene: "Grease fire in the fryer line of the tenant, Hearth & Rye.",
    account:
      "Section 12 of the lease requires the tenant to indemnify the landlord for fire from tenant operations. The fire marshal places the origin at the fryer. The tenant's manager told the marshal the suppression system had been tagged out of service for a week.",
    notes:
      "Section 12 of the lease requires the tenant to indemnify the landlord for fire from tenant operations. The fire marshal places the origin at the fryer. The tenant's manager told the marshal the suppression system had been tagged out of service for a week. The tenant is Hearth & Rye LLC, insured with Foundry Commercial.",
    adverseName: "Hearth & Rye LLC",
    adverseCarrier: "Foundry Commercial",
    adversePolicy: "FC-22018",
    signals: {
      citation: false,
      impactConsistent: true,
      insuredStatement: true,
      adverseAdmission: true,
      witness: false,
      wordVsWord: false,
      contractualIndemnity: true,
    },
    evidence: [
      { label: "Lease indemnity", present: true, note: "Section 12.", quote: "Lease section 12: tenant indemnifies landlord for fire from tenant operations." },
      { label: "Fire origin", present: true, note: "Marshal: the fryer.", quote: "Fire marshal: origin at the fryer." },
      { label: "Insured statement", present: true, note: "On the file.", quote: "Landlord: the fryer line fire started in the tenant space." },
      { label: "Admission", present: true, note: "Suppression tagged out.", quote: "Tenant manager: suppression tagged out of service for a week." },
      { label: "Photos", present: true, note: "Fryer line and hood.", quote: "Photo log: fryer line and hood." },
      { label: "Adverse carrier", present: true, note: "Foundry Commercial.", quote: "Foundry Commercial policy FC-22018 is on the file." },
      { label: "Proof of payment", present: true, note: "Indemnity issued.", quote: "Indemnity of $28,400.00 issued to Northwharf Retail LLC." },
    ],
  },
  {
    id: "CLM-17690",
    insured: "Helen Cho",
    line: "Property",
    lossDate: "2026-03-11",
    statuteYears: 3,
    jurisdiction: "Desk model",
    paidIndemnity: 11400,
    paidAlae: 640,
    deductibleApplies: true,
    deductibleAmount: 1000,
    scene: "A supply line under the kitchen sink let go. First-party dwelling.",
    account:
      "Sudden discharge from a failed supply line. The plumber found a corroded nut. The notes, the invoice, and the photos name no contractor, tenant, or product.",
    notes:
      "Sudden discharge from a failed supply line. The plumber found a corroded nut. The notes, the invoice, and the photos name no contractor, tenant, or product. The insured was home. There is no adverse party to pursue.",
    adverseName: null,
    adverseCarrier: null,
    adversePolicy: null,
    signals: {
      citation: false,
      impactConsistent: false,
      insuredStatement: true,
      adverseAdmission: false,
      witness: false,
      wordVsWord: false,
      contractualIndemnity: false,
    },
    evidence: [
      { label: "Insured statement", present: true, note: "Home at the time.", quote: "Insured: I was home when the supply line let go." },
      { label: "Plumber's note", present: true, note: "Corroded supply nut.", quote: "Plumber: corroded nut on the kitchen supply line." },
      { label: "Photos", present: true, note: "Cabinet and supply line.", quote: "Photo log: cabinet and failed supply line." },
      { label: "Adverse party", present: false, note: "None in the file.", quote: "Notes, invoice, and photos name no contractor, tenant, or product." },
      { label: "Proof of payment", present: true, note: "Indemnity issued.", quote: "Indemnity of $11,400.00 issued to Helen Cho." },
    ],
  },
  {
    id: "CLM-18821",
    insured: "Luis Ortega",
    line: "Auto",
    lossDate: "2026-08-04",
    statuteYears: 3,
    jurisdiction: "Desk model",
    paidIndemnity: 3300,
    paidAlae: 0,
    deductibleApplies: true,
    deductibleAmount: 500,
    scene: "Parked car in the Mission, struck overnight.",
    account:
      "The insured found a scrape along the driver side in the morning. There was no note and no plate. A neighbor heard a noise and saw taillights, and nothing else.",
    notes:
      "The insured found a scrape along the driver side in the morning. There was no note and no plate. The shop would not release a camera. A neighbor heard a noise and saw taillights, and nothing else. No one is named.",
    adverseName: null,
    adverseCarrier: null,
    adversePolicy: null,
    signals: {
      citation: false,
      impactConsistent: true,
      insuredStatement: true,
      adverseAdmission: false,
      witness: false,
      wordVsWord: false,
      contractualIndemnity: false,
    },
    evidence: [
      { label: "Insured statement", present: true, note: "Found in the morning.", quote: "Insured: I found a scrape along the driver side in the morning." },
      { label: "Photos", present: true, note: "Driver-side scrape.", quote: "Photo log: driver-side scrape, parked overnight." },
      { label: "Plate or name", present: false, note: "Neighbor saw taillights only.", quote: "Neighbor heard a noise and saw taillights, and nothing else." },
      { label: "Proof of payment", present: true, note: "Indemnity issued.", quote: "Indemnity of $3,300.00 issued to Luis Ortega." },
    ],
  },
];

function utcNoon(iso: string): number {
  const parsed = parseIsoDate(iso);
  if (!parsed) return Number.NaN;
  return Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12);
}

function addUtcDays(iso: string, days: number): string {
  return new Date(utcNoon(iso) + days * 86_400_000).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((utcNoon(to) - utcNoon(from)) / 86_400_000);
}

/**
 * Sample files dated against the November 17, 2026 demo clock. Shift every
 * date of loss by the same number of days so the desk story stays the same
 * on today's clock, the demo clock, or a pinned `RECOVERY_DESK_AS_OF`.
 */
export function claimsForClock(asOf = getAsOf()): Claim[] {
  const shift = daysBetween(DEMO_AS_OF, asOf);
  if (!Number.isFinite(shift) || shift === 0) return claims;
  return claims.map((claim) => ({
    ...claim,
    lossDate: addUtcDays(claim.lossDate, shift),
  }));
}

export function getClaim(id: string, asOf = getAsOf()): Claim | undefined {
  return claimsForClock(asOf).find((claim) => claim.id === id);
}
