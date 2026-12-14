export const environment = {
  production: true,
  // Placeholder: set the live API address here before building for production.
  backendAPIURL: 'https://api.venexa.example/api',
  /** Who staff are told to contact from the Help menu (an e-mail address or phone number). Empty: the menu tells them to ask their administrator. */
  supportContact: '',
  /** Set at start when assets/config.json is missing or wrong; the sign-in page says so (review GL-9). */
  configProblem: null as string | null,
};
