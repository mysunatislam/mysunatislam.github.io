export const CLAIMS: { id: string; name: string; to: string; do: string; see: string }[] = [
  { id: 'F1', name: 'Need check', to: '/app/new', do: 'choose Harbor Medicare Advantage and "Lumbar X-ray", then "Lumbar MRI"', see: '"No authorization needed", then "Authorization needed: 5 criteria".' },
  { id: 'F2', name: 'Chart reader', to: '/app/cases/PA-101', do: 'click "Read the chart"', see: '"5 of 5 met"; each criterion shows its chart line and confidence, and clicking it highlights the line.' },
  { id: 'F3', name: 'Gap finder', to: '/app/cases/PA-102', do: 'click "Read the chart"', see: '"4 of 5 met", "Therapy: 32 days found, 42 needed, 10 short", Send locked, and a question drafted for the doctor.' },
  { id: 'F4', name: 'Safe reading of "denies"', to: '/app/cases/PA-103', do: 'click "Read the chart"', see: 'saddle numbness listed as "Absent", "0 warning signs", and Urgent stays locked until a doctor attests.' },
  { id: 'F5', name: 'Deadline clock', to: '/app/clock', do: 'keep 5 Jan 2027 10:00, choose Medicare Advantage, then Employer', see: '"Tue 12 Jan 2027", then "Wed 20 Jan 2027", each with rule ID and source link.' },
  { id: 'F6', name: 'Cited letter', to: '/app/letters', do: 'choose PA-101, click "Create letter", then "Add unsupported sentence"', see: 'every clinical sentence ends with its chart line, such as [L3]; the added one turns red with "No source in chart" and Approve locks.' },
  { id: 'F7', name: 'Sign and send gate', to: '/app/cases/PA-101', do: 'click "Sign as doctor (demo)", then "Send (simulated)"', see: 'status "Sent (simulated)", due Tue 12 Jan 2027, a FHIR packet to view and copy, and a new row at /audit.' },
  { id: 'F8', name: 'Denial to appeal', to: '/app/appeals', do: 'open PA-104 and click "Build appeal"', see: 'the denial reason beside chart line L4 (98 days), "Appeal by Wed 10 Mar 2027" and a cited draft.' },
  { id: 'F9', name: 'Rule change with human approval', to: '/admin/rules', do: 'click "Approve 24-hour drug scenario"', see: 'PA-105 moves from Thu 7 Jan 16:30 to Tue 5 Jan 16:30 and to the top of the queue, marked "Scenario", with a new entry at /audit.' },
  { id: 'F10', name: 'Patient page', to: '/patient', do: 'choose PA-101 and switch English, Spanish, Bangla', see: 'status, next step and answer date in plain words, with no diagnosis shown.' },
]
