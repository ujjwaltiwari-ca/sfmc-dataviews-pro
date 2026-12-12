/** GA4 property for dataviews.pro. Public by design (it ships in every page). */
export const GA_MEASUREMENT_ID = 'G-SBP695LGQ5';

/** Inline gtag bootstrap for the static /views/, /guides/ and legal pages. */
export function staticGaSnippet(measurementId: string = GA_MEASUREMENT_ID): string {
  return `<script async src="https://www.googletagmanager.com/gtag/js?id=${measurementId}"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${measurementId}');
  document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[data-track]');if(a){gtag('event',a.getAttribute('data-track'),{link_url:a.getAttribute('href'),page_path:location.pathname});}});</script>`;
}
