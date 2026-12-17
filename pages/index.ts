/** Barrel export — keeps specs clean for interview walkthroughs. */
// Re-export HomePage so tests can import it from '../pages' instead of '../pages/HomePage'
export { HomePage } from './HomePage';
// Re-export RatesPage (Trips & Rates listing page object)
export { RatesPage } from './RatesPage';
// Re-export TripDetailPage (single trip / booking widget page object)
export { TripDetailPage } from './TripDetailPage';
// Re-export ContactPage (phone / email / address details page object)
export { ContactPage } from './ContactPage';

// Re-export the cookie-banner helper so tests can call it directly if needed
export { dismissCookieBanner } from './helpers';
