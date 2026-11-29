"use strict";

(() => {
  const bounds = { west: -9.43, east: 9.43, north: -7.02, south: 7.02 };
  const recess = { x: 5.48, z: 5.24 };
  const entry = { x: -5.06, z: 6.31, yaw: -.49, pitch: -.052 };
  const lobby = { west: -6.71, east: -2.73, z: 4.77 };
  const meetingDoor = { x: 5.69, north: 2.32, south: 4.16 };
  // Each partition has two endpoints in floor coordinates, plus its construction.
  const partitions = [
    { from: [bounds.west, lobby.z], to: [lobby.west, lobby.z], finish: "oak" },
    { from: [lobby.east, lobby.z], to: [-1.34, lobby.z], finish: "plaster" },
    { from: [-4.61, 1.34], to: [-4.61, 4.05], finish: "screen" },
    { from: [bounds.west, -.58], to: [-6.52, -.58], finish: "plaster" },
    { from: [meetingDoor.x, -1.24], to: [bounds.east, -1.24], finish: "meeting" },
    { from: [meetingDoor.x, -1.24], to: [meetingDoor.x, meetingDoor.north], finish: "glass" },
    { from: [meetingDoor.x, meetingDoor.south], to: [meetingDoor.x, recess.z], finish: "glass" },
  ];
  const meeting = {
    table: { x: 7.56, z: .96, width: 1.15, depth: 2.32 },
    chairs: [
      { x: 6.66, z: .40, yaw: Math.PI / 2 },
      { x: 6.66, z: 1.54, yaw: Math.PI / 2 },
      { x: 8.46, z: .40, yaw: -Math.PI / 2 },
      { x: 8.46, z: 1.54, yaw: -Math.PI / 2 },
    ],
  };
  const floorSections = [
    [bounds.west, bounds.east, bounds.north, recess.z],
    [bounds.west, recess.x, recess.z, bounds.south],
  ];

  const wallThickness = { oak: .19, plaster: .21, screen: .11, glass: .10, meeting: .24 };
  const extents = (x, z, w, d) => [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
  const partitionBounds = partitions.map(({ from: [x1, z1], to: [x2, z2], finish }) => {
    const thickness = wallThickness[finish];
    return extents((x1 + x2) / 2, (z1 + z2) / 2, Math.abs(x2 - x1) || thickness, Math.abs(z2 - z1) || thickness);
  });
  const furniture = [
    [-8.28, -7.13, .88, 3.61], [-6.32, -4.93, 2.18, 3.25],
    [-7.74, -1.03, -6.90, -6.21], [-8.98, -8.24, 5.29, 6.04],
    extents(8.86, 4.52, .62, .62),
    extents(meeting.table.x, meeting.table.z, meeting.table.width, meeting.table.depth),
    ...meeting.chairs.map(({ x, z }) => extents(x, z, .59, .57)),
  ];

  function withinFloor(x, z, radius) {
    if (x < bounds.west + radius || x > bounds.east - radius ||
        z < bounds.north + radius || z > bounds.south - radius) return false;
    const dx = Math.max(0, recess.x - x);
    const dz = Math.max(0, recess.z - z);
    return dx * dx + dz * dz >= radius * radius;
  }

  const plan = {
    bounds, recess, floorSections, entry, lobby, meetingDoor, partitions, wallThickness,
    partitionBounds, furniture, meeting, withinFloor,
  };
  if (typeof module !== "undefined") module.exports = plan;
  globalThis.officeFloorPlan = plan;
})();
