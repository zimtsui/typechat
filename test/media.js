import assert from 'node:assert/strict';
import test from 'node:test';
import { MIMEType } from 'node:util';
import { Media } from '../build/media.js';

const binary = text => new TextEncoder().encode(text).buffer;

test('Media image rejects non-image MIME type', () => {
    assert.throws(() => new Media.Image(binary('hello'), new MIMEType('text/plain')), {
        message: 'Major MIME type of image must be `image`.',
    });
});

for (const mimeType of ['application/octet-stream', 'application/pdf', 'image/png']) {
    test(`Media text rejects unsupported MIME type ${mimeType}`, () => {
        assert.throws(() => new Media.Text('hello', new MIMEType(mimeType)), {
            name: 'TypeError',
            message: `Unsupported MIME type: ${mimeType}`,
        });
    });
}

for (const [essence, raw] of [
    ['application/json', '{"message":"hello & goodbye"}'],
    ['application/x-latex', '$x^2 + y^2$'],
    ['application/xml', '<message>Hello &amp; goodbye</message>'],
]) {
    for (const parameters of ['', ';charset=utf-8']) {
        const mimeType = essence + parameters;
        test(`Media text preserves content and MIME type for ${mimeType}`, () => {
            const media = new Media.Text(raw, new MIMEType(mimeType));

            assert.strictEqual(String(media), raw);
            assert.strictEqual(
                media.quote(),
                `<typechat:quotation mime-type="${mimeType}"><![CDATA[${raw}]]></typechat:quotation>`,
            );
        });
    }
}

test('Media text quotes as verbatim quotation', () => {
    const media = new Media.Text('hello', new MIMEType('text/plain'));

    assert.strictEqual(media.quote().trim(), '<typechat:quotation mime-type="text/plain"><![CDATA[hello]]></typechat:quotation>');
});

test('Media binary payloads stringify as base64', () => {
    assert.strictEqual(String(new Media.Image(binary('hello'), new MIMEType('image/png'))), 'aGVsbG8=');
    assert.strictEqual(String(new Media.Pdf(binary('pdf'))), 'cGRm');
});
