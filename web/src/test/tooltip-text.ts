/** Assert a chart popup's visible content independently of its currency styling spans. */
export function tooltipText(html: string): string {
  return (
    new DOMParser().parseFromString(html.replace(/<br\s*\/?\s*>/g, '\n'), 'text/html').body.textContent ?? ''
  );
}
