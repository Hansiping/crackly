export type Flavor = 'strawberry' | 'chocolate' | 'ice'
export type ToyEvent = 'press' | 'crack' | 'break' | 'release'
export interface Toy {
  // x,y in [0,1], origin top left. pressure in [0,1], 0 releases.
  squeeze(x:number, y:number, pressure:number): void
  reset(flavor:Flavor): void
  setPrint?(image: HTMLCanvasElement | null): void
  dispose(): void
}
export type MountToy = (host:HTMLElement, flavor:Flavor, emit:(event:ToyEvent)=>void)=>Toy
