import type OpenAI from 'openai';
import { Media } from '../../media.ts';
import { Text } from '../../text.ts';


export async function encodeInputContent(part: Text | Media): Promise<OpenAI.Responses.ResponseInputContent> {
    if (part instanceof Text)
        return {
            type: 'input_text',
            text: part.raw,
        };
    else if (part instanceof Media.Text)
        return {
            type: 'input_text',
            text: part.quote(),
        };
    else if (part instanceof Media.Image)
        return {
            type: 'input_image',
            image_url: `data:${part.mimeType.essence};base64,${await part.toBase64()}`,
            detail: 'high',
        };
    else if (part instanceof Media.Pdf)
        return {
            type: 'input_file',
            file_data: `data:${part.mimeType.essence};base64,${await part.toBase64()}`,
        };
    else throw new Error();
}
