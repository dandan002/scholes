import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import { Quaternion, Vector3 } from "three";
import { WARES } from "./progress";
import { CUSTOMERS, STATIONS, type Place } from "./script";

const url = (file: string) => `${import.meta.env.BASE_URL}models/${file}.glb`;
const load = (file: string) => useGLTF(url(file), false, false); // no external decoders

export const useModel = load;
export const useClips = () => load("animations").animations;

// Fetch everything up front, so walking through a door or trying on a hat never waits.
const people = ["apprentice", "guard", ...Object.values(STATIONS).flatMap((s) => s.model ?? []), ...Object.values(CUSTOMERS).map((c) => c.model)];
const props = ["goose", ...WARES.hatter.map((w) => w.id)];
for (const file of new Set([
  "town", "town_collision", "hall", "hall_collision", "animations",
  ...people.map((n) => `characters/${n}`), ...props.map((n) => `props/${n}`),
])) useGLTF.preload(url(file), false, false);

export interface Spot { position: Vector3; rotation: Quaternion }

/** The SPOT_ markers placed in Blender, by name without the prefix. */
export function useSpots(place: Place): (name: string) => Spot {
  const { scene } = load(place);
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    const found = new Map<string, Spot>();   // same object every time, so effects don't re-run
    return (name) => {
      const known = found.get(name);
      if (known) return known;
      const marker = scene.getObjectByName(`SPOT_${name}`);
      if (!marker) throw new Error(`${place}.glb has no SPOT_${name}`);
      const spot = {
        position: marker.getWorldPosition(new Vector3()),
        rotation: marker.getWorldQuaternion(new Quaternion()),
      };
      found.set(name, spot);
      return spot;
    };
  }, [scene, place]);
}
