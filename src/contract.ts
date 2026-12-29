export type Flavor = 'strawberry' | 'chocolate' | 'ice'
export type Worry = 'limit' | 'alarm' | 'heart'
export type ToyEvent = 'press' | 'crack' | 'break' | 'release'
export interface Toy {
  // x,y in [0,1], origin top left. pressure in [0,1], 0 releases.
  squeeze(x:number, y:number, pressure:number): void
  reset(flavor:Flavor, worry?:Worry): void
  setPrint?(image: HTMLCanvasElement | null): void
  dispose(): void
}
export type MountToy = (host:HTMLElement, flavor:Flavor, emit:(event:ToyEvent)=>void, worry?:Worry)=>Toy
