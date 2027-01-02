# Recovery Desk claim import format

Pilot mode accepts one claims file plus optional supporting documents.

## JSON (`recovery-desk.claims.v1`)

```json
{
  "format": "recovery-desk.claims.v1",
  "claims": [
    {
      "id": "CLM-1001",
      "insured": "Ada Cole",
      "line": "Auto",
      "lossDate": "2026-04-12",
      "statuteYears": 3,
      "jurisdiction": "Desk model",
      "paidIndemnity": 4200,
      "paidAlae": 100,
      "deductibleApplies": true,
      "deductibleAmount": 500,
      "scene": "Intersection on 4th.",
      "notes": "The other driver ran a red light.",
      "account": "The other driver ran a red light.",
      "adverseName": "Sam Ortiz",
      "adverseCarrier": "City Mutual",
      "adversePolicy": "CM-1",
      "signals": {
        "citation": true,
        "impactConsistent": true,
        "insuredStatement": true,
        "adverseAdmission": false,
        "witness": true,
        "wordVsWord": false,
        "contractualIndemnity": false
      },
      "evidence": [
        {
          "label": "Proof of payment",
          "present": true,
          "note": "Indemnity issued.",
          "quote": "Indemnity of $4,200.00 issued to Ada Cole."
        }
      ]
    }
  ]
}
```

A bare array of claim objects is also accepted. `line` must be `Auto`, `Property`, or `Commercial`. Dates are `YYYY-MM-DD`. Signals may sit under `signals` or as top-level fields.

## CSV

The header must include:

`id,insured,line,lossDate,statuteYears,jurisdiction,paidIndemnity,paidAlae,deductibleApplies,deductibleAmount,scene,notes,account,adverseName,adverseCarrier,adversePolicy,citation,impactConsistent,insuredStatement,adverseAdmission,witness,wordVsWord,contractualIndemnity,evidence`

`evidence` is a JSON array in one cell. Boolean cells accept `true`/`false`, `yes`/`no`, or `1`/`0`.

## Documents

Attach PDF or image files in the `documents` field. Name each file `CLAIMID__original-name.pdf`, for example `CLM-1001__police-report.pdf`. Allowed types: PDF, JPEG, PNG, WebP, GIF. Each file must be 10 MB or smaller.

The desk refuses the whole import if any claim row or document name is invalid. Nothing is written until every check passes.
