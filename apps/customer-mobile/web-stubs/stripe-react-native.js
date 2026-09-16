const React = require("react");

function StripeProvider({ children }) {
  return children || null;
}

async function initPaymentSheet() {
  return { error: { message: "Stripe native payments are not available on web." } };
}

async function presentPaymentSheet() {
  return { error: { message: "Stripe native payments are not available on web." } };
}

async function handleURLCallback() {
  return false;
}

module.exports = {
  StripeProvider,
  initPaymentSheet,
  presentPaymentSheet,
  handleURLCallback,
};