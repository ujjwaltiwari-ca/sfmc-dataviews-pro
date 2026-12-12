export type LegalSection = {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
};

export type LegalPageContent = {
  slug: 'privacy' | 'terms';
  title: string;
  metaDescription: string;
  lastUpdated: string;
  sections: LegalSection[];
};

export const LEGAL_PAGES: LegalPageContent[] = [
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    metaDescription:
      'How DataViews.pro collects, uses, and protects information when you use the SFMC schema browser and SQL sandbox.',
    lastUpdated: '2026-12-12',
    sections: [
      {
        heading: 'Overview',
        paragraphs: [
          'DataViews.pro ("we", "the Service") is operated by Ujjwal Tiwari. This policy explains what information we collect when you use the website. The Service has no user accounts and does not require sign-in.',
        ],
      },
      {
        heading: 'Information we collect',
        paragraphs: ['Depending on how you use the Service, we may process:'],
        bullets: [
          'Usage data — anonymous analytics such as page views and feature interactions (Vercel Analytics; Google Analytics 4 when configured).',
          'Technical data — browser type, approximate location from IP, and standard server logs required to operate the Service.',
        ],
      },
      {
        heading: 'How we use information',
        paragraphs: [
          'We use collected information to provide and improve the Service, prevent abuse, diagnose errors, and understand aggregate product usage. We do not sell your personal information.',
        ],
      },
      {
        heading: 'Third-party services',
        paragraphs: [
          'The Service relies on trusted processors including Vercel (hosting and analytics) and Google Analytics. Each provider processes data under their own terms and privacy policies. SQL you write in the sandbox stays in your browser and is not sent to our servers.',
        ],
      },
      {
        heading: 'Cookies and local storage',
        paragraphs: [
          'We use browser local storage for theme preference and workspace state. Optional staging access may set a short-lived HttpOnly cookie. Analytics providers may set their own cookies when enabled.',
        ],
      },
      {
        heading: 'Data retention',
        paragraphs: [
          'Workspace state and query history are stored only in your browser and can be cleared at any time. Analytics data retention follows Vercel and Google Analytics settings.',
        ],
      },
      {
        heading: 'Your choices',
        paragraphs: [
          'The schema browser and SQL sandbox are free to use without an account. You can disable non-essential cookies via your browser.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: [
          'Privacy questions or data requests: contact Ujjwal Tiwari via LinkedIn (https://www.linkedin.com/in/ujjwaltiwari/) or https://ujjwaltiwari.com.',
        ],
      },
    ],
  },
  {
    slug: 'terms',
    title: 'Terms of Use',
    metaDescription:
      'Terms governing use of DataViews.pro — SFMC data view reference, SQL sandbox, and templates.',
    lastUpdated: '2026-12-12',
    sections: [
      {
        heading: 'Agreement',
        paragraphs: [
          'By accessing DataViews.pro you agree to these Terms of Use. If you do not agree, do not use the Service.',
        ],
      },
      {
        heading: 'Service description',
        paragraphs: [
          'DataViews.pro provides reference schemas, relationship visualization, SQL generation utilities, and templates for Salesforce Marketing Cloud practitioners. The Service is an independent tool and is not affiliated with, endorsed by, or sponsored by Salesforce, Inc.',
        ],
      },
      {
        heading: 'No warranty on schema accuracy',
        paragraphs: [
          'Data view field definitions, relationships, and generated SQL are provided for practitioner convenience. SFMC behavior varies by account, business unit, stack, and release. Always validate queries in your own tenant before production use. We do not guarantee completeness, correctness, or fitness for a particular purpose.',
        ],
      },
      {
        heading: 'Acceptable use',
        paragraphs: ['You agree not to:'],
        bullets: [
          'Attempt to disrupt, scrape, or overload the Service or its APIs.',
          'Use the Service to process regulated data you are not authorized to handle.',
          'Misrepresent generated SQL or schema content as official Salesforce documentation.',
        ],
      },
      {
        heading: 'Intellectual property',
        paragraphs: [
          'The Service, branding, and original content are owned by Ujjwal Tiwari. Salesforce, Marketing Cloud, and related marks are trademarks of Salesforce, Inc. Schema reference material is informed by official documentation and community sources cited in Platform Info.',
        ],
      },
      {
        heading: 'Limitation of liability',
        paragraphs: [
          'To the fullest extent permitted by law, the Service is provided "as is" without warranties. We are not liable for indirect, incidental, or consequential damages arising from use of generated SQL, or schema reference material — including data loss, send errors, or query timeouts in your SFMC account.',
        ],
      },
      {
        heading: 'Changes',
        paragraphs: [
          'We may update these Terms or the Service at any time. Continued use after changes constitutes acceptance. Material changes will be reflected in the "Last updated" date above.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: [
          'Questions about these Terms: contact Ujjwal Tiwari via LinkedIn (https://www.linkedin.com/in/ujjwaltiwari/) or https://ujjwaltiwari.com.',
        ],
      },
    ],
  },
];
