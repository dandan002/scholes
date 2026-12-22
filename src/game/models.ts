import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import { Quaternion, Vector3 } from "three";

const url = (file: string) => `${import.meta.env.BASE_URL}models/${file}.glb`;
const load = (file: string) => useGLTF(url(file), false, false); // no external decoders

export const useModel = load;
export const useClips = () => load("animations").animations;

export interface Spot { position: Vector3; rotation: Quaternion }

/** The SPOT_ markers placed in Blender, by name without the prefix. */
export function useSpots(): (name: string) => Spot {
  const { scene } = load("hall");
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    return (name) => {
      const marker = scene.getObjectByName(`SPOT_${name}`);
      if (!marker) throw new Error(`hall.glb has no SPOT_${name}`);
      return {
        position: marker.getWorldPosition(new Vector3()),
        rotation: marker.getWorldQuaternion(new Quaternion()),
      };
    };
  }, [scene]);
}
