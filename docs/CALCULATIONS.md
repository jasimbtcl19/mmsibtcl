# Fee, Demand Note and Revenue Calculations

## Demand Note total (per service, `services/{key}`)
```
VAT      = round((application + allocation) × vatPercent / 100)     // default vatPercent = 15
total    = application + allocation + VAT + deposit                  // deposit carries NO VAT
```
Default catalogue:
| Service | Application | Allocation | VAT 15% | Deposit | Total |
|---|---|---|---|---|---|
| intl | 5,000 | 30,000 | 5,250 | 100,000 | 140,250 |
| local1 | 4,000 | 20,000 | 3,600 | 0 | 27,600 |
| local2 | 2,000 | 5,000 | 1,050 | 0 | 8,050 |
| inmarsat | 0 | 0 | 0 | 100,000 | 100,000 |

Handling charge ("25% of Satellite Invoice") is a note only — not included in the demand-note total.
Rules: demand note `amount` must equal `services/{key}.total` (or the fallback map if the collection is empty).
Old demand notes keep the amount stored at issue time.

## Revenue report (MIS → Payments & Revenue)
Computed from `demandNotes` + `services` catalogue (client-side, filtered set):
- **Total Demand Note Amount** = Σ amount of all demand notes (Paid + Awaiting Payment)
- **Total Collected** = Σ amount of demand notes with `status == "Paid"`
- **Outstanding** = Total Demand Note Amount − Total Collected
- **Security Deposit Collected** = Σ deposit component of Paid demand notes (held, NOT BTCL revenue)
- **VAT Collected** = Σ VAT component of Paid demand notes (payable to government)
- **Service Charges Collected** = Collected − Deposit Collected − VAT Collected
- **Deduction %** = `settings/mis.deductionPercent` (editable in MIS; not hardcoded; default 0)
- **Deductions** = round(Service Charges × Deduction % / 100)
- **Gross Collection** = Total Collected
- **BTCL Net Revenue** = Service Charges − Deductions

Security deposits are tracked per vessel in the Security Deposit report:
applicable deposit (catalogue) · demanded (when a demand note exists) · received (when paid) ·
refunded/adjusted (Σ `adjustments` for that application) · outstanding.

## Security deposit refund / adjustment
Recorded in `adjustments` (`type`: Refund | Adjustment, `amount`, `note`, `createdBy`, `createdAt`) by
revenue/admin/superadmin; also written to `auditLogs` as `ADJUSTMENT_RECORDED`.

## Payment flow (unchanged, simulated)
`payments/{demandNoteId}` with `simulated: true`, method in bKash/Card/SSLCommerz/ekpay,
`result` Success/Failed. A successful payment sets the demand note to `Paid` (rule checks the
payment document `result == "Success"`), then admin allocates the MMSI → application `Completed`.
No real gateway is connected; nothing claims real money movement.
