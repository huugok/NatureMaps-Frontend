import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiGet, apiSend } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('apiGet incluye credentials: include', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const data = await apiGet<{ ok: boolean }>('/routes');
    expect(data).toEqual({ ok: true });
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ credentials: 'include' });
  });

  it('apiSend soporta POST/PUT/DELETE con credentials: include, 204 y errores JSON', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 9 }), { status: 201 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Ya existe una ruta con ese nombre' }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);

    const created = await apiSend<{ id: number }>('POST', '/routes', { name: 'Prueba' });
    expect(created).toEqual({ id: 9 });
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });

    await expect(apiSend<null>('DELETE', '/routes/9')).resolves.toBeNull();
    expect(fetchMock.mock.calls[1]![1]).toMatchObject({ method: 'DELETE', credentials: 'include' });

    await expect(apiSend('PUT', '/routes/9', { name: 'Dup' })).rejects.toMatchObject({
      status: 409,
      message: 'Ya existe una ruta con ese nombre',
    });
  });
});
