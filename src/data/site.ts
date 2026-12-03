export const site = {
  name: 'Parker Hamilton',
  origin: 'https://parkerhamilton.ca',
  defaultTitle: 'Parker Hamilton · Behavioural Science & Consumer Insights',
  titleTemplate: '%s — Parker Hamilton',
  description:
    'Portfolio of Parker Hamilton (M.Sc. in Management, Marketing & Behavioural Science). Experiments, consumer research, analytics, and interactive financial tools.',
  email: 'parkerhamilton5324@gmail.com',
  linkedinUrl: undefined as string | undefined,
  location: 'Ottawa, Canada',
  credential: 'M.Sc. in Management (Marketing & Behavioural Science)',
  ogImage: '/assets/site/og-default.png',
} as const;

export const navigation = [
  { label: 'Work', href: '/#work' },
  { label: 'About', href: '/#about' },
  { label: 'Contact', href: '/#contact' },
] as const;
