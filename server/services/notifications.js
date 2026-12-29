const { sendEmail, clientUrl, escapeHtml } = require('../integrations/email');

const formatDate = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function sendPaymentFailed(user) {
  const link = `${clientUrl()}/pricing`;
  const until = formatDate(user.graceUntil);
  return sendEmail({
    to: user.email,
    subject: 'Your Premium payment failed',
    text: [
      `Hi ${user.name},`,
      '',
      `We could not take the payment for your Premium subscription. Premium stays active until ${until}.`,
      '',
      `To keep it, open "Manage subscription" and update your card: ${link}`,
    ].join('\n'),
    html: `
      <p>Hi ${escapeHtml(user.name)},</p>
      <p>We could not take the payment for your Premium subscription. Premium stays active until <strong>${until}</strong>.</p>
      <p>To keep it, open <a href="${link}">Manage subscription</a> and update your card.</p>`,
  });
}

function sendLinkEmail(user, { subject, intro, action, link, note }) {
  return sendEmail({
    to: user.email,
    subject,
    text: [`Hi ${user.name},`, '', intro, '', `${action}: ${link}`, '', note].join('\n'),
    html: `
      <p>Hi ${escapeHtml(user.name)},</p>
      <p>${intro}</p>
      <p><a href="${link}">${action}</a></p>
      <p style="color:#6b7280;font-size:12px">${note}</p>`,
  });
}

const sendVerifyEmail = (user, token) =>
  sendLinkEmail(user, {
    subject: 'Confirm your email',
    intro: 'Welcome to Smart Grocery Planner. Please confirm that this is your email address.',
    action: 'Confirm email',
    link: `${clientUrl()}/verify-email?token=${token}`,
    note: 'The link works for 48 hours. If you did not create this account, you can ignore this email.',
  });

const sendPasswordReset = (user, token) =>
  sendLinkEmail(user, {
    subject: 'Reset your password',
    intro: 'Someone asked to reset the password of your Smart Grocery Planner account.',
    action: 'Choose a new password',
    link: `${clientUrl()}/reset-password?token=${token}`,
    note: 'The link works for one hour. If it wasn’t you, ignore this email and your password stays the same.',
  });

function sendHouseholdInvite({ to, from, household }) {
  const link = `${clientUrl()}/household?join=${household.inviteCode}`;
  return sendEmail({
    to,
    subject: `${from.name} invited you to a household`,
    text: [
      'Hi,',
      '',
      `${from.name} (${from.email}) invited you to join "${household.name}" on Smart Grocery Planner and share a pantry, meal plan and shopping list.`,
      '',
      `Join: ${link}`,
      `Or enter this code on the Household page: ${household.inviteCode}`,
      '',
      'If you don’t know this person, you can ignore this email.',
    ].join('\n'),
    html: `
      <p>Hi,</p>
      <p>${escapeHtml(from.name)} (${escapeHtml(from.email)}) invited you to join <strong>${escapeHtml(household.name)}</strong> on Smart Grocery Planner and share a pantry, meal plan and shopping list.</p>
      <p><a href="${link}">Join the household</a></p>
      <p>Or enter this code on the Household page: <strong>${household.inviteCode}</strong></p>
      <p style="color:#6b7280;font-size:12px">If you don’t know this person, you can ignore this email.</p>`,
  });
}

module.exports = { sendPaymentFailed, sendVerifyEmail, sendPasswordReset, sendHouseholdInvite };
