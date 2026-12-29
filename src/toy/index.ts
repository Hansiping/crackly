import type { MountToy } from '../contract'
import { createToy } from './engine'

export const mountToy: MountToy = (host, flavor, emit) => {
  const { squeeze, reset, dispose } = createToy(host, flavor, emit)
  return { squeeze, reset, dispose }
}
