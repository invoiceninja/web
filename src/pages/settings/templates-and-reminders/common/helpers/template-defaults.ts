/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { TemplateBody, Templates } from '$app/common/interfaces/statics';

/**
 * Look up the default subject and body for a template tab without writing to settings.
 */
export function getDefaultTemplate(
  templates: Templates | undefined,
  templateId: string
): TemplateBody {
  if (!templates || !templateId) {
    return { subject: '', body: '' };
  }

  let template = templates[templateId as keyof Templates];

  if (!template && templateId === 'partial_payment') {
    template = templates.payment_partial;
  }

  return {
    subject: template?.subject || '',
    body: template?.body || '',
  };
}

/**
 * Convert HTML default template content into plain text suitable for an editor placeholder.
 */
export function formatTemplatePlaceholder(html?: string): string {
  if (!html) {
    return '';
  }

  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
