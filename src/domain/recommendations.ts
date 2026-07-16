import type { Merchant, RiskCalculation, Recommendation } from '../types';
import { calculateRisk } from './riskModel';

export function generateRecommendation(merchant: Merchant, riskAnalysis: RiskCalculation): Recommendation {
  const { primaryReason } = riskAnalysis;
  const name = merchant.name;

  // Let's calculate some variables for the personalization
  const revChangePct = merchant.revenuePrevMonth > 0 
    ? Math.round(Math.abs((merchant.revenueCurrentMonth - merchant.revenuePrevMonth) / merchant.revenuePrevMonth) * 100)
    : 0;

  switch (primaryReason) {
    case 'Revenue Decline':
    case 'Revenue Crisis & Imminent Renewal':
      return {
        action: 'Schedule Executive Business Review',
        playbook: 'Initiate a deep dive review of the client\'s usage and alignment. Target their executive sponsor to demonstrate ROI and present features that help them optimize operations.',
        outreachTemplate: `Subject: Executive Business Review & Strategic Alignment - ${name}

Hi Team,

I hope you're having a productive week.

I've been reviewing your account usage and monthly metrics. Given your upcoming renewal and a recent ${revChangePct}% drop in monthly transaction volume, I want to ensure we're doing everything we can to support your business goals. 

Could we schedule a brief 25-minute business review next week? I'd like to share some optimization strategies tailored for the ${merchant.industry} sector to help you maximize your ROI.

Best regards,
[CSM Name]
Customer Success Manager`
      };

    case 'Login Frequency':
    case 'Recent drop in engagement':
      return {
        action: 'Arrange Product Adoption & Training Session',
        playbook: 'Organize a training session focusing on high-value features. The user\'s login frequency has dropped significantly. Identify new team members who may need onboarding.',
        outreachTemplate: `Subject: Getting the most out of your platform - ${name}

Hi Team,

I noticed that platform logins from your team have slowed down recently, and I wanted to check in. 

We recently launched several new features in our workspace specifically designed to streamline workflows in ${merchant.industry}. I'd love to host a quick 15-minute refresher training for your active users or onboard any new team members.

Are you available for a quick sync this Thursday at 2 PM?

Best regards,
[CSM Name]
Customer Success Manager`
      };

    case 'Support Tickets':
    case 'Overdue Payment & Support Backlog':
      return {
        action: 'Escalate to Support Director & Schedule Sync',
        playbook: `Ensure all unresolved support tickets (${merchant.unresolvedSupportTickets}) are assigned to senior engineers. Establish a daily or bi-weekly sync with the merchant's technical lead until unresolved tickets are under control.`,
        outreachTemplate: `Subject: High Support Priority Status - ${name}

Hi Team,

I see that you currently have ${merchant.unresolvedSupportTickets} unresolved support tickets. I want to apologize for the delay in resolving these technical issues.

I have personally escalated these to our Support Engineering Director. I would like to schedule a daily 10-minute touchpoint with your technical team to ensure we are communicating progress and unblocking your operations.

Please let me know if a sync tomorrow at 10 AM works for you.

Best regards,
[CSM Name]
Customer Success Manager`
      };

    case 'Customer NPS':
    case 'Severe Detractor':
      return {
        action: 'Schedule Customer Satisfaction Remediation Call',
        playbook: `This merchant reported an NPS of ${merchant.nps}. Immediately schedule a call to listen to their feedback, compile a list of friction points, and assign an engineer or product manager to resolve their highest-priority issue.`,
        outreachTemplate: `Subject: Feedback & Next Steps - ${name}

Hi Team,

Thank you for providing your feedback in our recent customer satisfaction survey. 

We take your rating of ${merchant.nps}/10 very seriously. I want to understand exactly where we fell short and what we can do immediately to improve your experience. 

Could we connect for a brief call tomorrow or next Monday? I will bring our Product Lead to ensure your feedback is directly translated into action items.

Best regards,
[CSM Name]
Customer Success Manager`
      };

    case 'Payment Status':
      return {
        action: 'Coordinate Billing Follow-up & Payment Plan',
        playbook: `The account is currently flagged as having an "${merchant.paymentStatus}" billing status. Reach out to their accounts payable contact to resolve the outstanding invoice and offer flexible terms if they are facing operational headwinds.`,
        outreachTemplate: `Subject: Urgent Invoice Payment Update - ${name}

Hi Team,

I hope this message finds you well. 

I'm reaching out from the Customer Success team regarding your current account subscription. Our records show that the invoice for this billing cycle is currently marked as ${merchant.paymentStatus}.

To prevent any temporary disruptions to your service, could you check in with your billing department to see if this can be processed? If you need a duplicate copy of the invoice or would like to discuss alternative options, I am here to assist.

Best regards,
[CSM Name]
Customer Success Manager`
      };

    case 'Renewal Schedule':
      return {
        action: 'Initiate Renewal Planning & Retention Sync',
        playbook: `The merchant renewal is in ${merchant.daysUntilRenewal} days. Review active contract terms, usage data, and coordinate a retention/growth plan. Identify potential upsell opportunities or blockers.`,
        outreachTemplate: `Subject: Upcoming Subscription Renewal Planning - ${name}

Hi Team,

Hard to believe, but your annual subscription renewal is coming up in ${merchant.daysUntilRenewal} days! 

I want to make sure we make the renewal process as seamless as possible. I would love to sync for 15 minutes next week to review your usage over the past year, confirm your licensing requirements, and discuss terms for the upcoming period.

Let me know what day and time work best for you.

Best regards,
[CSM Name]
Customer Success Manager`
      };

    case 'Inactivity':
      return {
        action: 'Initiate Re-engagement Outreach Campaign',
        playbook: `The account has been inactive for several days (last active: ${merchant.lastActiveDate}). Send a personal check-in note to identify roadblocks, verify if there are user changes, or ask if they need assistance.`,
        outreachTemplate: `Subject: Quick check-in from your Success Team - ${name}

Hi Team,

I hope everything is going well.

I noticed there hasn't been much activity on your account over the last couple of weeks. I wanted to reach out and see if there are any technical roadblocks, integrations, or training needs we can help clear up.

Let me know if you'd like to jump on a quick call to check in, or if there's anything else I can assist you with.

Best regards,
[CSM Name]
Customer Success Manager`
      };

    default:
      return {
        action: 'Conduct Standard Quarterly Check-in',
        playbook: 'The account is healthy and stable. Keep touchpoints regular. Share general product updates, customer success stories, and explore if they can act as a reference or check for upsell potential.',
        outreachTemplate: `Subject: Checking in & Product Updates - ${name}

Hi Team,

I hope you're having a great month!

Your account metrics look fantastic—engagement is solid, and operations are running smoothly. I wanted to thank you for your partnership and share a quick overview of our new features releasing next month.

If you have 10 minutes sometime in the next few weeks, I'd love to sync and hear how things are going on your end.

Best regards,
[CSM Name]
Customer Success Manager`
      };
  }
}
export function getAnalyzedMerchants(merchants: Merchant[]) {
  return merchants.map(merchant => {
    const riskAnalysis = calculateRisk(merchant);
    const recommendation = generateRecommendation(merchant, riskAnalysis);
    return {
      ...merchant,
      riskAnalysis,
      recommendation
    };
  });
}
