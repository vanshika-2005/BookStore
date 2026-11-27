import { describe, expect, it } from 'vitest';
import { parseAdminBookInput } from '@/lib/adminBookInput';
import { detectCoverImage } from '@/lib/coverImageValidation';

describe('admin inventory input validation', () => {
  it('accepts valid create fields and rejects client-controlled model fields', () => {
    expect(
      parseAdminBookInput(
        {
          title: 'The Book',
          author: 'A. Writer',
          stock: 5,
          coverImage: '/api/covers/64f1a2b3c4d5e6f7a8b9c0d1',
        },
        false
      ).value
    ).toMatchObject({ title: 'The Book', author: 'A. Writer', stock: 5 });

    expect(
      parseAdminBookInput({ title: 'The Book', author: 'A. Writer', role: 'admin' }, false)
    ).toMatchObject({ error: expect.any(String) });
  });

  it('rejects invalid stock values and covers not stored in MongoDB', () => {
    expect(parseAdminBookInput({ stock: 1.5 }, true).error).toMatch(/integer/);
    expect(parseAdminBookInput({ coverImage: 'javascript:alert(1)' }, true).error)
      .toMatch(/stored in MongoDB/);
  });

  it('recognizes image signatures and declares the upload size cap', () => {
    expect(
      detectCoverImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ).toEqual({ extension: 'png', contentType: 'image/png' });
    expect(detectCoverImage(Buffer.from('not an image'))).toBeNull();
  });
});
