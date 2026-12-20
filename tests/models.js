// Check the same indexed geometry used by WebGL and the software renderer.
// No browser required. Textures and actual lighting are also checked visually.
{
  const match = create(11, 1, false);
  const player = match.me;
  const keeper = match.keep[0];
  let triangles = 0;
  for (const [i, style] of HAIRSTYLES.entries()) {
    const p = i % 2 ? keeper : player;
    p.profile = upgradeProfile({
      name: 'Model check', num: 9, skin: i % 4, hair: i % 6, boots: 1, style,
      gear: Object.keys(GEAR), ratings: buildRatings(),
    });
    const appearance = Player3D.appearance(p, true);
    const sizes = [];
    for (const level of [0, 1, 2, 3]) {
      const {vertices, indices} = Player3D.makeModel(appearance, 1, level, false);
      const count = vertices.length / 13;
      assert.ok(count > 0 && Number.isInteger(count));
      assert.ok(vertices.every(Number.isFinite), style);
      assert.ok(indices.length > 0 && indices.length % 3 === 0);
      assert.ok(indices.every(k => k >= 0 && k < count), style);
      for (let k = 12; k < vertices.length; k += 13)
        assert.ok(Number.isInteger(vertices[k]) && vertices[k] >= 0 && vertices[k] < 13);
      triangles += indices.length / 3;
      sizes.push(count);
    }
    assert.ok(sizes[0] < sizes[2] && sizes[2] < sizes[3], style);
  }
  // Ignore face and body color changes. Every cut needs its own silhouette
  // at each camera distance, including the low-detail outfield mesh.
  for (const level of [0,1,2,3]) {
    const signatures = new Set();
    for(const style of HAIRSTYLES){
      const profile=upgradeProfile({name:'Style test',num:4,skin:1,hair:2,boots:0,style,gear:[],ratings:buildRatings()});
      const look=Player3D.appearance({...player,profile},true);
      const {vertices:v}=Player3D.makeModel(look,1,level,true);
      let top=-1;
      const outline=Array(36).fill(0);
      for(let i=0;i<v.length;i+=13){
        if(v[i+12]!==1)continue;
        const x=v[i],y=v[i+1],z=v[i+2];
        assert.ok(Math.abs(x)<.27 && y>-.32 && y<.30 && Math.abs(z)<.3,style);
        top=Math.max(top,y);
        if(y>.058)assert.ok(Math.hypot(v[i+3],v[i+4],v[i+5])>.98,style+' bad normal at detail '+level);
        const band=y<-.045?0:y<.06?1:2;
        const slot=Math.floor((Math.atan2(x,z)+Math.PI)*6/Math.PI)%12+band*12;
        outline[slot]=Math.max(outline[slot],Math.round(1e4*Math.hypot(x,y,z)));
      }
      assert.ok(top>.127 && top<.29,style);
      const signature=outline.join('/');
      assert.ok(!signatures.has(signature),style+' duplicates another haircut at detail '+level);
      signatures.add(signature);
    }
  }
  console.log('All 19 hair silhouettes are distinct at each of four detail levels, with finite normals and head bounds.');
  // A buzz cut is one short, closed crown. Check the same head on each
  // distance setting so the old raised strands cannot reappear on a switch.
  {
    const buzz = upgradeProfile({
      name: 'Crop', num: 4, skin: 2, hair: 0, boots: 1, style: 'Buzz cut',
      gear: [], ratings: buildRatings(),
    });
    const look = Player3D.appearance({ ...player, profile: buzz }, true);
    assert.equal(look.style, HAIRSTYLES.indexOf('Buzz cut'));
    for (const level of [0, 1, 2, 3]) {
      const { vertices: v, indices: ids } = Player3D.makeModel(look, 1, level);
      const hair = new Set();
      let top = -Infinity;
      for (let k = 0; k < v.length; k += 13) {
        if (v[k + 12] !== 1) continue;
        top = Math.max(top, v[k + 1]);
        // Above the ears the only untextured, matte surface is the crop.
        if (Math.abs(v[k + 9] - 0.035) < 1e-6) {
          hair.add(k / 13);
          assert.ok(Math.hypot(v[k+3], v[k+4], v[k+5]) > 0.99);
        }
      }
      assert.ok(top > 0.128 && top < 0.14, 'Close cut at detail ' + level);
      // All edges are shared twice except for the perimeter at the hairline.
      const edges = new Map();
      for (let i = 0; i < ids.length; i += 3) {
        if (!hair.has(ids[i])) continue;
        for (let j = 0; j < 3; j++) {
          const a = ids[i+j], b = ids[i+(j+1)%3];
          assert.ok(hair.has(b));
          const key = Math.min(a,b) + '/' + Math.max(a,b);
          edges.set(key, (edges.get(key) || 0) + 1);
        }
      }
      assert.ok(edges.size > 0);
      for (const [edge, count] of edges) {
        assert.ok(count === 2 || (count === 1 &&
          edge.split('/').every(k => v[13 * Number(k) + 1] < 0.075)), 'Open crown at ' + edge);
      }
    }
  }
  const checkRig = p => {
    const pose = playerPose(p, match, v.cam.yaw);
    const bones = Player3D.skeleton(pose);
    assert.equal(bones.length, 13);
    assert.ok(bones.flat(2).every(Number.isFinite));
    return pose;
  };
  const standing = checkRig(keeper);
  for (const side of [-1, 1]) {
    keeper.diveDir = side;
    keeper.dive = 0.25;
    const pose = checkRig(keeper);
    assert.ok(pose.legs.every((leg, i) => leg.ankle[1] > standing.legs[i].ankle[1]));
    assert.ok(pose.head[0] * side > 0.5);
  }
  for (const move of Object.keys(MOVES)) {
    match.skill(player, move, { x: 0, z: 1 });
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      player.move.t = player.move.dur * t;
      checkRig(player);
    }
  }
  player.move = null;
  v.snap(match);
  const raster = yaw => {
    player.yaw = yaw;
    const base = v.project(player.x, 0, player.z);
    const {crop, pixels} = Player3D.draw(v, player, match, base);
    const frame = pixels.slice(0, crop.w * crop.h * 4);
    assert.ok(frame.some((x, i) => i % 4 === 3 && x > 0));
    return frame;
  };
  assert.notDeepEqual(raster(0), raster(Math.PI / 2));
  console.log('3D players passed', HAIRSTYLES.length, 'haircuts, 4 detail levels,', triangles, 'triangles, all dribbles and both dives.');
}
