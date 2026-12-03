const fs = require('node:fs');
const assert = require('node:assert/strict');

const read = path => fs.readFileSync(path, 'utf8');
const tour = read('public/platform-onboarding.js');
const css = read('public/platform-onboarding.css');
const customer = read('public/customer.html');
const driver = read('apps/driver/public/index.html');
const customerAuth = read('public/auth.js');
const driverAuth = read('apps/driver/public/auth.js');

assert(tour.includes("customer: [") && tour.includes("driver: ["), 'The tour must define separate Customer and Driver guides.');
for (const control of ['Skip tour', 'Next', 'Back', 'Finish']) assert(tour.includes(control), 'The tour must include ' + control + '.');
assert(tour.includes("localStorage.setItem(key, '1')") && tour.includes("String(user?.id || user?.email"), 'Tour completion must be remembered per signed-in account.');
assert(tour.includes("document.addEventListener('account-ready'") && tour.includes("document.body.dataset.guestPreview === 'true'"), 'The tour must wait for a validated account and stay hidden in guest preview.');
assert(customer.includes('platform-onboarding.js') && customer.includes('platform-onboarding.css'), 'Customer entry page must load the tour script and styles.');
assert(driver.includes('platform-onboarding.js') && driver.includes('platform-onboarding.css'), 'Driver entry page must load the tour script and styles.');
assert(customerAuth.includes('window.swiftHaulCurrentUser = user;') && driverAuth.includes('window.swiftHaulCurrentUser = user;'), 'Both apps must expose their validated account for reliable first-login tour startup.');
assert(css.includes('.sh-onboarding-backdrop') && css.includes('.sh-onboarding-dialog'), 'The onboarding modal must have its responsive overlay styles.');
console.log('Customer and Driver first-login tours are wired correctly.');
