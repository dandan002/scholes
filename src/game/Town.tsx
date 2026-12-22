import { useFrame } from "@react-three/fiber";
import { StaticCollider } from "bvhecctrl";
import { useMemo } from "react";
import { Box3, Mesh, Ray, Vector3, type Object3D } from "three";
import { Goose } from "./Goose";
import { useModel, useSpots } from "./models";
import { stage } from "./store";

const SKY = "#a9d8f2";
const ray = new Ray(), head = new Vector3(), hit = new Vector3();

export function Town() {
  const { scene } = useModel("town");
  const collision = useModel("town_collision").scene;
  const spot = useSpots("town");

  const buildings = useMemo(() => {
    const list: { object: Object3D; box: Box3 }[] = [];
    scene.updateMatrixWorld(true);
    for (const object of scene.children) {
      const ground = object.name === "ground";
      object.traverse((m) => {
        if (m instanceof Mesh) { m.receiveShadow = true; m.castShadow = !ground; }
      });
      if (object.name.startsWith("house_") || object.name.startsWith("tall_") || object.name === "gate" || object.name === "trading_house") {
        list.push({ object, box: new Box3().setFromObject(object) });
      }
    }
    return list;
  }, [scene]);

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
      <fog attach="fog" args={[SKY, 38, 95]} />
      <hemisphereLight args={["#e8f3ff", "#a7a06a", 1.6]} />
      <directionalLight
        position={[-14, 24, 16]}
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
      {["goose_a", "goose_b", "goose_c"].map((id) => <Goose key={id} home={spot(id)} />)}
    </>
  );
}
