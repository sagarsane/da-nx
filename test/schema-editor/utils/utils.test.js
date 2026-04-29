import { expect } from '@esm-bundle/chai';
import { loadSchemas, saveSchema } from '../../../nx/blocks/schema-editor/utils/utils.js';

const mockHeaders = { get: () => null };

function mockResponse(overrides) {
  return { headers: mockHeaders, ...overrides };
}

function makeSchemaHtml(obj) {
  return `\n<body>\n  <header></header>\n  <main><div><pre><code>${JSON.stringify(obj, null, 2)}</code></pre></div></main>\n  <footer></footer>\n</body>\n`;
}

function mockFetchSequence(...responses) {
  const original = window.fetch;
  let i = 0;
  window.fetch = async () => {
    const r = responses[i];
    i += 1;
    return r;
  };
  return () => { window.fetch = original; };
}

describe('schema-editor/utils', () => {
  describe('loadSchemas', () => {
    it('returns empty object when list fetch fails', async () => {
      // loadSchemas makes a fallback org-level request when the site request fails
      const restore = mockFetchSequence(
        mockResponse({ ok: false, status: 404 }),
        mockResponse({ ok: false, status: 404 }),
      );
      try {
        const result = await loadSchemas('myorg', 'mysite');
        expect(result).to.deep.equal({});
      } finally {
        restore();
      }
    });

    it('loads a valid schema', async () => {
      const schema = { title: 'Dealer', type: 'object', properties: {} };
      const restore = mockFetchSequence(
        mockResponse({ ok: true, json: async () => [{ name: 'dealer', path: '/myorg/mysite/.da/forms/schemas/dealer.html' }] }),
        mockResponse({ ok: true, text: async () => makeSchemaHtml(schema) }),
      );
      try {
        const result = await loadSchemas('myorg', 'mysite');
        expect(result.dealer.title).to.equal('Dealer');
      } finally {
        restore();
      }
    });

    it('skips a corrupt schema and still returns the valid one', async () => {
      const validSchema = { title: 'Valid', type: 'object', properties: {} };
      const brokenHtml = '<body><main><div><pre><code>{ "oops": </code></pre></div></main></body>';
      const restore = mockFetchSequence(
        mockResponse({
          ok: true,
          json: async () => [
            { name: 'broken', path: '/myorg/mysite/.da/forms/schemas/broken.html' },
            { name: 'valid', path: '/myorg/mysite/.da/forms/schemas/valid.html' },
          ],
        }),
        mockResponse({ ok: true, text: async () => brokenHtml }),
        mockResponse({ ok: true, text: async () => makeSchemaHtml(validSchema) }),
      );
      try {
        const result = await loadSchemas('myorg', 'mysite');
        expect(result.broken).to.be.undefined;
        expect(result.valid.title).to.equal('Valid');
      } finally {
        restore();
      }
    });

    it('skips a schema whose source fetch fails', async () => {
      const restore = mockFetchSequence(
        mockResponse({ ok: true, json: async () => [{ name: 'gone', path: '/myorg/mysite/.da/forms/schemas/gone.html' }] }),
        mockResponse({ ok: false, status: 404 }),
      );
      try {
        const result = await loadSchemas('myorg', 'mysite');
        expect(result.gone).to.be.undefined;
      } finally {
        restore();
      }
    });
  });

  describe('saveSchema', () => {
    it('saves valid JSON successfully', async () => {
      const original = window.fetch;
      window.fetch = async () => mockResponse({ ok: true, status: 200 });
      try {
        const result = await saveSchema('/myorg/mysite', 'test', '{"title":"Test"}');
        expect(result.status).to.equal(200);
        expect(result.error).to.be.undefined;
      } finally {
        window.fetch = original;
      }
    });

    it('returns an error when the DA save request fails', async () => {
      const original = window.fetch;
      window.fetch = async () => mockResponse({ ok: false, status: 500 });
      try {
        const result = await saveSchema('/myorg/mysite', 'test', '{"title":"Test"}');
        expect(result.error).to.include('500');
      } finally {
        window.fetch = original;
      }
    });
  });
});
