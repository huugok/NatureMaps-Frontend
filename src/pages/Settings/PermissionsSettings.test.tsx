import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/renderWithProviders'
import { PermissionsSettings } from './PermissionsSettings'

describe('PermissionsSettings', () => {
  it('muestra los tres permisos en una fila con su interruptor', () => {
    renderWithProviders(<PermissionsSettings onBack={() => undefined} />)

    expect(screen.getByRole('heading', { name: 'Permisos' })).toBeInTheDocument()
    expect(screen.getByText('Ubicación')).toBeInTheDocument()
    expect(screen.getByText('Cámara')).toBeInTheDocument()
    expect(screen.getByText('Notificaciones')).toBeInTheDocument()
    expect(screen.getAllByRole('switch')).toHaveLength(3)
  })
})
