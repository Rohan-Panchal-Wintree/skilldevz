export const reports = [
  {
    slug: 'retail-performance-benchmark', title: 'Retail Performance Benchmark',
    category: 'Retail & e-commerce', format: 'Operating benchmark', prices: { EUR: 1900, AED: 7500 }, accent: 'indigo',
    description: 'Use a sample retail dataset to benchmark checkout conversion, basket value, and gross margin across two sales channels.',
    takeaways: ['Channel scorecard with the underlying numerators and denominators.', 'A worked comparison of revenue and gross profit.', 'Two improvement tests and an acquisition-channel check.'],
    sections: [
      { heading: 'Scope and method', body: 'Fictional monthly data for the same period and product mix. Conversion uses purchasing sessions divided by all sessions. A purchasing session placed one order in this sample. Revenue excludes taxes and refunds.' },
      { heading: 'Channel scorecard', body: 'Web: 12,000 sessions, 360 orders, $21,600 revenue, and $12,960 direct costs. Mobile: 18,000 sessions, 360 orders, $18,000 revenue, and $11,700 direct costs. Web converted 3.0% with a $60 basket. Mobile converted 2.0% with a $50 basket.' },
      { heading: 'Margin and opportunity', body: 'Web gross profit was $8,640 at 40% margin. Mobile gross profit was $6,300 at 35% margin. At the same mobile basket size and unit economics, moving conversion from 2.0% to 2.2% would yield 36 more orders, $1,800 in revenue, and $630 in gross profit before overhead. Treat this as a scenario, not a forecast.' },
      { heading: 'Recommended tests', body: 'Share a faster checkout with a random mobile segment and monitor completion and refunds. Test a relevant add-on with eligible visitors and measure gross profit per session. Compare results by traffic source to check whether a change in acquisition explains the gap.' },
    ],
  },
  {
    slug: 'saas-retention-brief', title: 'SaaS Customer Retention Brief',
    category: 'Subscription businesses', format: 'Cohort analysis', prices: { EUR: 2400, AED: 9500 }, accent: 'teal',
    description: 'Review how activation and 30-day retention vary across fictional signup cohorts, with an investigation plan for onboarding.',
    takeaways: ['A two-cohort comparison with a consistent 30-day window.', 'An activation indicator and a retention guardrail.', 'An onboarding experiment with a clear decision rule.'],
    sections: [
      { heading: 'Scope and method', body: 'This fictional subscription analysis compares two monthly cohorts with a complete 30-day window. Activation is publishing a first workspace within seven days. Retention is using the product during days 24 to 30.' },
      { heading: 'Cohort results', body: 'Cohort A has 200 signups, 120 activated accounts (60%), and 104 retained accounts (52%). Cohort B has 250 signups, 135 activated accounts (54%), and 115 retained accounts (46%). B has more retained users in absolute terms, and a rate six percentage points lower.' },
      { heading: 'What to investigate', body: 'Check whether acquisition channels, team size, pricing, or product outages changed. Report rates within each sufficiently large segment. The cohort data shows which rates changed, while a controlled experiment can estimate whether a particular onboarding change improves them.' },
      { heading: 'Proposed experiment', body: 'Randomly assign new accounts to current onboarding or a guided first-workspace checklist. Compare seven-day activation, then review mature 30-day retention. Monitor support requests per signup and make a rollout decision after both groups finish the observation window.' },
    ],
  },
  {
    slug: 'small-business-unit-economics', title: 'Small Business Unit Economics',
    category: 'Small business finance', format: 'Planning worksheet', prices: { EUR: 1500, AED: 6000 }, accent: 'amber',
    description: 'Work through a fictional service business’s unit contribution and monthly break-even point under three pricing scenarios.',
    takeaways: ['A worked break-even calculation with cost assumptions.', 'A price sensitivity comparison that includes capacity.', 'A checklist for revisiting inputs before a decision.'],
    sections: [
      { heading: 'Base assumptions', body: 'The fictional business charges $120 per appointment and incurs $45 in variable cost per appointment. Monthly fixed costs are $4,500. Capacity is 100 appointments per month. Operating profit in this model excludes tax and financing.' },
      { heading: 'Calculate contribution and break-even', body: 'The base appointment contributes $75. Break-even is $4,500 divided by $75, or 60 appointments. At 75 appointments the operation generates $5,625 in contribution and $1,125 of operating profit before tax and financing.' },
      { heading: 'Stress the price and the capacity', body: 'At $105, unit contribution is $60 and break-even is 75 appointments. At $135, contribution is $90 and break-even is 50 appointments. At a fixed 60 appointments, monthly operating profit would be -$900, $0, and $900 at the low, base, and high prices respectively. Volume is held constant for this calculation.' },
      { heading: 'Prepare a decision', body: 'Classify each cost by how it behaves with volume, validate capacity with booking records, and test price sensitivity on a small eligible group. Update the model with observed demand and compare expected monthly contribution before committing.' },
    ],
  },
];
