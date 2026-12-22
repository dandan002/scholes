import { useFrame } from "@react-three/fiber";
import { StaticCollider } from "bvhecctrl";
import { useMemo, useRef } from "react";
import { Box3, Mesh, Ray, Vector3, type DirectionalLight, type Object3D } from "three";
import { Birds, Townsfolk } from "./CityLife";
import { Goose } from "./Goose";
import { useModel, useSpots } from "./models";
import { stage } from "./store";

const SKY = "#b5def3";
const SCENERY = new Set(["ground", "city", "water", "ripples"]);   // too far or too flat to cast shadows
const SUN = new Vector3(-14, 24, 16);
const ray = new Ray(), head = new Vector3(), hit = new Vector3();

export function Town() {
  const { scene } = useModel("town");
  const collision = useModel("town_collision").scene;
  const spot = useSpots("town");

  const buildings = useMemo(() => {
    const list: { object: Object3D; box: Box3 }[] = [];
    scene.updateMatrixWorld(true);
    for (const object of scene.children) {
      const scenery = SCENERY.has(object.name);
      object.traverse((m) => {
        if (m instanceof Mesh) { m.receiveShadow = true; m.castShadow = !scenery; }
      });
      if (object.name.startsWith("house_") || object.name.startsWith("tall_") || object.name === "gate" || object.name === "trading_house") {
        list.push({ object, box: new Box3().setFromObject(object) });
      }
    }
    return list;
  }, [scene]);

  const { sails, ripples } = useMemo(() => ({
    sails: scene.children.filter((o) => o.name.startsWith("sails_")),
    ripples: scene.getObjectByName("ripples")!,
  }), [scene]);
  const sun = useRef<DirectionalLight>(null);
  useFrame(({ clock }, dt) => {
    sails.forEach((s, i) => s.rotateZ(-Math.min(dt, 0.1) * (0.5 + i * 0.12)));
    ripples.position.x = (clock.elapsedTime * 0.45) % 12;            // the pattern repeats every 12 m
    // Shadows only cover the area round the player. Moving in 2 m steps keeps their edges still.
    const p = stage.player?.group?.position;
    if (!p || !sun.current) return;
    const x = Math.round(p.x / 2) * 2, z = Math.round(p.z / 2) * 2;
    sun.current.position.set(SUN.x + x, SUN.y, SUN.z + z);
    sun.current.target.position.set(x, 0, z);
    sun.current.target.updateMatrixWorld();
  });

  // Anything tall between the camera and the player steps out of the way.
  useFrame(({ camera }) => {
    const p = stage.player?.group?.position;
    if (!p) return;
    head.copy(p).setY(p.y + 0.4);
    ray.origin.copy(camera.position);
    ray.direction.subVectors(head, camera.position);
    const distance = ray.direction.length();
    ray.direction.divideScalar(distance);
    for (const { object, box } of buildings) {
      const inTheWay = distance < 11 && (box.containsPoint(camera.position)
        || (ray.intersectBox(box, hit) !== null && hit.distanceTo(camera.position) < distance - 0.6));
      object.visible = !inTheWay || box.containsPoint(head);
    }
  });

  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 60, 230]} />
      <hemisphereLight args={["#e8f3ff", "#a7a06a", 1.6]} />
      <directionalLight
        ref={sun}
        position={SUN}
        intensity={2.3}
        color="#fff1d6"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-camera-far={70}
        shadow-normalBias={0.06}
      />
      <primitive object={scene} />
      <StaticCollider>
        <primitive object={collision} visible={false} />
      </StaticCollider>
      <Townsfolk />
      <Birds />
      {["goose_a", "goose_b", "goose_c"].map((id) => <Goose key={id} home={spot(id)} />)}
    </>
  );
}
