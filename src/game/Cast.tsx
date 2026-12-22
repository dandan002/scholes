import { useFrame } from "@react-three/fiber";
import { StaticCollider, characterStatus } from "bvhecctrl";
import { useMemo, useRef } from "react";
import { Euler, Quaternion, Vector3, type Group } from "three";
import { Actor } from "./Actor";
import { useSpots, type Spot } from "./models";
import { STATIONS, type StationId } from "./script";
import { stage, useGame } from "./store";

const UP = new Vector3(0, 1, 0);
const target = new Quaternion();

/** Where each station is on the floor. */
export function useStations() {
  const spot = useSpots();
  return useMemo(() => Object.entries(STATIONS).map(([id, s]) => {
    const place: Spot = typeof s.at === "string" ? spot(s.at) : {
      position: new Vector3(s.at[0], 0, s.at[1]),
      rotation: new Quaternion().setFromEuler(new Euler(0, (s.at[2] * Math.PI) / 180, 0)),
    };
    return { id: id as StationId, ...s, ...place };
  }), [spot]);
}

function Person({ id, model, position, rotation }: Spot & { id: string; model: string }) {
  const ref = useRef<Group>(null);
  const talking = useGame((s) => s.talk?.station === id);
  const clip = useGame((s) => s.clips[id]);

  useFrame((_, dt) => {                       // turn to the player while talking, then back
    if (!ref.current) return;
    if (talking) {
      const p = characterStatus.position;
      target.setFromAxisAngle(UP, Math.atan2(p.x - position.x, p.z - position.z));
    } else target.copy(rotation);
    ref.current.quaternion.slerp(target, 1 - Math.exp(-8 * dt));
  });

  return (
    <>
      <group ref={ref} position={position}>
        <Actor model={model} clip={clip ?? (talking ? "talk" : "idle")} />
      </group>
      <StaticCollider>
        <mesh position={[position.x, position.y + 0.8, position.z]} visible={false}>
          <cylinderGeometry args={[0.28, 0.28, 1.6, 8]} />
        </mesh>
      </StaticCollider>
    </>
  );
}

function Guard({ id }: { id: string }) {
  const { position, rotation } = useSpots()(id);
  const clip = useGame((s) => s.clips[id]);
  return (
    <group
      ref={(g) => { if (g) stage.actors[id] = g; }}
      position={position}
      quaternion={rotation}
    >
      <Actor model="guard" clip={clip} />
    </group>
  );
}

export function Cast() {
  return (
    <>
      {useStations().map(({ id, model, position, rotation }) =>
        model && <Person key={id} id={id} model={model} position={position} rotation={rotation} />)}
      <Guard id="guard_a" />
      <Guard id="guard_b" />
    </>
  );
}
