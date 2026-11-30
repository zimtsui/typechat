import assert from 'node:assert/strict';
import test from 'node:test';
import { MIMEType } from 'node:util';
import { Media } from '../build/media.js';

test('Media image rejects non-image MIME type', () => {
    assert.throws(() => new Media.Image(new Blob(['hello']), new MIMEType('text/plain')), {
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

test('Media binary payloads encode as base64', async () => {
    const image = new Media.Image(new Blob([Uint8Array.of(0, 128, 255)]), new MIMEType('image/png'));
    const pdf = new Media.Pdf(new Blob(['pdf']));

    assert.strictEqual(await image.toBase64(), 'AID/');
    assert.strictEqual(await pdf.toBase64(), 'cGRm');
});
