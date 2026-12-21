import { describe, expect, it } from 'vitest';
import { htmlToPlainText, richContent, sanitiseHtml } from './common/rich-text.js';

describe('cleaning editor HTML', () => {
  it('keeps ordinary formatting, English and Bangla', () => {
    const html =
      '<h2>Heading</h2><p>Plain <strong>bold</strong> <em>italic</em> <u>under</u> <s>gone</s></p>' +
      '<p>বাংলা <strong>গুরুত্বপূর্ণ</strong> যুক্তাক্ষর: ক্ষ, জ্ঞ, শ্রী</p>' +
      '<ul><li>one<ul><li>nested</li></ul></li></ul><ol start="3"><li>three</li></ol>' +
      '<blockquote>quoted</blockquote><hr />';
    expect(sanitiseHtml(html)).toBe(html);
  });

  it('keeps tables and the allowed styles', () => {
    const html =
      '<table><thead><tr><th colspan="2">Head</th></tr></thead><tbody><tr><td>a</td><td>b</td></tr></tbody></table>' +
      '<p style="text-align:center;line-height:1.6;margin-left:2em"><span style="color:#a32020;background-color:#fff3b0;font-size:18px;font-family:\'Noto Sans Bengali\', serif">x</span></p>';
    const clean = sanitiseHtml(html);
    expect(clean).toContain('<table>');
    expect(clean).toContain('colspan="2"');
    expect(clean).toContain('text-align:center');
    expect(clean).toContain('color:#a32020');
    expect(clean).toContain('font-size:18px');
    expect(clean).toContain('Noto Sans Bengali');
  });

  it('removes scripts, event handlers, frames, forms and styles that could do harm', () => {
    const attacks = [
      '<script>alert(1)</script><p>after</p>',
      '<p onclick="steal()">click</p>',
      '<img src=x onerror=alert(1)>',
      '<iframe src="https://evil.example"></iframe>',
      '<svg onload=alert(1)></svg>',
      '<form action="https://evil.example"><input name=a></form>',
      '<style>body{display:none}</style><p>hi</p>',
      '<object data="x"></object><embed src="x">',
      '<p style="background:url(javascript:alert(1))">x</p>',
      '<p style="position:fixed;top:0;left:0;width:100%">overlay</p>',
      '<span style="font-family:x;}body{display:none">x</span>',
      '<span style="color:expression(alert(1))">x</span>',
      '<base href="https://evil.example/">',
      '<meta http-equiv="refresh" content="0;url=https://evil.example">',
    ];
    for (const attack of attacks) {
      const clean = sanitiseHtml(attack).toLowerCase();
      for (const bad of [
        '<script',
        'onerror',
        'onclick',
        'onload',
        '<iframe',
        '<svg',
        '<form',
        '<input',
        '<style',
        '<object',
        '<embed',
        '<img',
        '<base',
        '<meta',
        'javascript:',
        'expression',
        'position',
        'url(',
        'display',
      ]) {
        expect(clean, `${attack} -> ${clean}`).not.toContain(bad);
      }
    }
    expect(sanitiseHtml('<script>alert(1)</script><p>after</p>')).toBe('<p>after</p>');
  });

  it('allows only safe links, opened safely', () => {
    expect(sanitiseHtml('<a href="https://example.test/a">ok</a>')).toBe(
      '<a href="https://example.test/a" target="_blank" rel="noopener noreferrer nofollow">ok</a>',
    );
    expect(sanitiseHtml('<a href="mailto:a@example.test">mail</a>')).toContain(
      'mailto:a@example.test',
    );
    for (const href of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,<script>1</script>',
      'vbscript:x',
      '//evil.example/x',
      ' javascript:alert(1)',
    ]) {
      const clean = sanitiseHtml(`<a href="${href}">x</a>`);
      expect(clean, href).not.toMatch(/href="(javascript|data|vbscript|\/\/)/i);
      expect(clean.toLowerCase(), href).not.toContain('javascript:');
    }
  });
});

describe('plain text from HTML', () => {
  it('keeps paragraphs apart and decodes entities, in both languages', () => {
    const html =
      '<h1>Title</h1><p>First &amp; second &lt;line&gt;<br>next line</p><p>বাংলা অনুচ্ছেদ</p>' +
      '<ul><li>one</li><li>two</li></ul><table><tr><td>a</td><td>b</td></tr></table>';
    expect(htmlToPlainText(html)).toBe(
      'Title\n\nFirst & second <line>\nnext line\n\nবাংলা অনুচ্ছেদ\n\none\ntwo\n\na\tb',
    );
  });

  it('turns content with no visible text into nothing', () => {
    expect(richContent('<p></p><p><br></p>')).toEqual({ html: null, text: null });
    expect(richContent('<script>alert(1)</script>')).toEqual({ html: null, text: null });
    expect(richContent('<p>Hello <strong>world</strong></p>')).toEqual({
      html: '<p>Hello <strong>world</strong></p>',
      text: 'Hello world',
    });
  });

  it('cannot be fooled into showing markup as text', () => {
    expect(richContent('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>').text).toBe(
      '<script>alert(1)</script>',
    );
    // ...and the HTML form keeps it escaped
    expect(richContent('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>').html).not.toContain(
      '<script',
    );
  });
});
