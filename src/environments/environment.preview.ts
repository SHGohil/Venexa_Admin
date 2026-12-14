// TEMPORARY (dashboard prototype preview only): the throwaway preview API on 5097. Removed after the review.
export const environment = {
  production: false,
  backendAPIURL: 'http://localhost:5097/api',
  /** Who staff are told to contact from the Help menu (an e-mail address or phone number). Empty: the menu tells them to ask their administrator. */
  supportContact: '',
  /** Set at start when assets/config.json is missing or wrong; the sign-in page says so (review GL-9). */
  configProblem: null as string | null,
};
