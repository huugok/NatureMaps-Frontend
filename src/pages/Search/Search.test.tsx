import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderWithProviders'
import { Search } from './Search'

const { speciesCatalog } = vi.hoisted(() => ({ speciesCatalog: [
  {
    id: 1,
    scientificName: 'Citrus × aurantium',
    names: [{ name: 'Naranjo', language: 'es' }],
    content: null,
    profile: null,
    enrichment: null,
    image: null,
  },
  {
    id: 2,
    scientificName: 'Citrus limon',
    names: [{ name: 'Limonero', language: 'es' }],
    content: null,
    profile: null,
    enrichment: null,
    image: null,
  },
  {
    id: 3,
    scientificName: 'Olea europaea',
    names: [{ name: 'Olivo', language: 'es' }],
    content: null,
    profile: null,
    enrichment: null,
    image: null,
  },
]}))

vi.mock('../../services/ficha', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/ficha')>()
  return {
    ...actual,
    getAllSpeciesList: vi.fn().mockResolvedValue(speciesCatalog),
    getFloweringSpecies: vi.fn().mockImplementation((month: number) => Promise.resolve(month === 2 ? [speciesCatalog[0]] : [])),
    getFloweringSpeciesInRange: vi.fn().mockResolvedValue([speciesCatalog[0]]),
  }
})

describe('Search', () => {
  afterEach(() => {
    delete (navigator as unknown as { geolocation?: unknown }).geolocation;
    delete (navigator as unknown as { permissions?: unknown }).permissions;
    localStorage.clear();
    vi.unstubAllGlobals();
  })

  it('permite escribir en el buscador', () => {
    renderWithProviders(<Search />)
    const input = screen.getByPlaceholderText('Buscar una planta…')
    fireEvent.change(input, { target: { value: 'olivo' } })
    expect(input).toHaveValue('olivo')
  })

  it('carga el catálogo completo al entrar aunque todavía no haya texto', async () => {
    renderWithProviders(<Search />)

    expect(await screen.findByRole('button', { name: /Naranjo.*Citrus × aurantium/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Limonero.*Citrus limon/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Olivo.*Olea europaea/i })).toBeInTheDocument()
  })

  it('busca por nombre común y científico sin distinguir mayúsculas ni acentos', async () => {
    renderWithProviders(<Search />)
    const input = screen.getByPlaceholderText('Buscar una planta…')
    await screen.findByRole('button', { name: /Naranjo.*Citrus × aurantium/i })

    fireEvent.change(input, { target: { value: 'NARANJO' } })
    expect(screen.getByRole('button', { name: /Naranjo.*Citrus × aurantium/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Limonero.*Citrus limon/i })).not.toBeInTheDocument()

    fireEvent.change(input, { target: { value: 'citrus' } })
    expect(screen.getByRole('button', { name: /Naranjo.*Citrus × aurantium/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Limonero.*Citrus limon/i })).toBeInTheDocument()

    fireEvent.change(input, { target: { value: 'limónero' } })
    expect(screen.getByRole('button', { name: /Limonero.*Citrus limon/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Olivo.*Olea europaea/i })).not.toBeInTheDocument()
  })

  it('filtra el catálogo por un intervalo de meses de floración', async () => {
    renderWithProviders(<Search />)
    await screen.findByRole('button', { name: /Naranjo.*Citrus × aurantium/i })
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar por floración' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Desde' }), { target: { value: '2' } })
    fireEvent.change(screen.getByRole('slider', { name: 'Hasta' }), { target: { value: '2' } })

    expect(await screen.findByRole('button', { name: /Naranjo.*Citrus × aurantium/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Limonero.*Citrus limon/i })).not.toBeInTheDocument()
  })

  it('muestra un mensaje explícito cuando la búsqueda no encuentra especies', async () => {
    renderWithProviders(<Search />)
    await screen.findByRole('button', { name: /Naranjo.*Citrus × aurantium/i })
    fireEvent.change(screen.getByPlaceholderText('Buscar una planta…'), { target: { value: 'zzzz' } })

    expect(screen.getByRole('status')).toHaveTextContent('No se han encontrado plantas')
    expect(screen.queryByRole('button', { name: /Naranjo/i })).not.toBeInTheDocument()
  })

  it('devuelve la especie seleccionada al pulsar un resultado', async () => {
    const onSelectSpecies = vi.fn()
    renderWithProviders(<Search onSelectSpecies={onSelectSpecies} />)
    await screen.findByRole('button', { name: /Naranjo.*Citrus × aurantium/i })

    fireEvent.click(screen.getByRole('button', { name: /Naranjo.*Citrus × aurantium/i }))

    expect(onSelectSpecies).toHaveBeenCalledWith(speciesCatalog[0])
  })

})
