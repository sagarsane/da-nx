import { expect } from '@esm-bundle/chai';
import { loadSchemas, saveSchema } from '../../../nx/blocks/schema-editor/utils/utils.js';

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
      const restore = mockFetchSequence({ ok: false, status: 404 });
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
        { ok: true, json: async () => [{ name: 'dealer', path: '/myorg/mysite/.da/forms/schemas/dealer.html' }] },
        { ok: true, text: async () => makeSchemaHtml(schema) },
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
        {
          ok: true,
          json: async () => [
            { name: 'broken', path: '/myorg/mysite/.da/forms/schemas/broken.html' },
            { name: 'valid', path: '/myorg/mysite/.da/forms/schemas/valid.html' },
          ],
        },
        { ok: true, text: async () => brokenHtml },
        { ok: true, text: async () => makeSchemaHtml(validSchema) },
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
        { ok: true, json: async () => [{ name: 'gone', path: '/myorg/mysite/.da/forms/schemas/gone.html' }] },
        { ok: false, status: 404 },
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
    it('returns an error without calling fetch when JSON is invalid', async () => {
      let fetchCalled = false;
      const original = window.fetch;
      window.fetch = async () => {
        fetchCalled = true;
        return { ok: true, status: 200 };
      };
      try {
        const result = await saveSchema('/myorg/mysite', 'test', '{ bad json }');
        expect(result.error).to.include('Invalid JSON');
        expect(fetchCalled).to.be.false;
      } finally {
        window.fetch = original;
      }
    });

    it('saves valid JSON successfully', async () => {
      const original = window.fetch;
      window.fetch = async () => ({ ok: true, status: 200 });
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
      window.fetch = async () => ({ ok: false, status: 500 });
      try {
        const result = await saveSchema('/myorg/mysite', 'test', '{"title":"Test"}');
        expect(result.error).to.include('500');
      } finally {
        window.fetch = original;
      }
    });
  });
});
