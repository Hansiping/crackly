import type { MountToy } from '../contract'
import { createToy } from './engine'

export const mountToy: MountToy = (host, flavor, emit, worry) => {
  const { squeeze, reset, setPrint, dispose } = createToy(host, flavor, emit, { worry })
  return { squeeze, reset, setPrint, dispose }
}
