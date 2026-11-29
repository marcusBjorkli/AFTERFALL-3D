/* AFTERFALL P1.4 – rectilinear first-person perspective.
 * The eye's full peripheral field is not equivalent to a fixed-perspective
 * computer display. A 55° vertical field on a typical monitor avoids the
 * exaggerated perspective of the previous 75° setting. The image remains
 * a standard pinhole perspective, not a fisheye shader.
 */
export const FIRST_PERSON_CAMERA_REV='AF.FP.CAMERA.P1.4';
export const DEFAULT_VERTICAL_FOV_DEGREES=55;
export const MIN_VERTICAL_FOV_DEGREES=45;
export const MAX_VERTICAL_FOV_DEGREES=68;
export function firstPersonVerticalFov(value=DEFAULT_VERTICAL_FOV_DEGREES){
 if(typeof value!=='number'||!Number.isFinite(value))
   throw RangeError('Invalid first-person vertical field of view');
 return Math.max(MIN_VERTICAL_FOV_DEGREES,
   Math.min(MAX_VERTICAL_FOV_DEGREES,value));
}
export function horizontalFieldOfViewDegrees(vertical,aspect){
 if(!Number.isFinite(aspect)||aspect<=0||aspect>10)
   throw RangeError('Invalid first-person camera aspect ratio');
 const v=firstPersonVerticalFov(vertical)*Math.PI/180;
 return 2*Math.atan(Math.tan(v/2)*aspect)*180/Math.PI;
}
export function firstPersonCameraMetrics(vertical=DEFAULT_VERTICAL_FOV_DEGREES,aspect=16/9){
 const verticalDegrees=firstPersonVerticalFov(vertical);
 return {revision:FIRST_PERSON_CAMERA_REV,
   projection:'rectilinear',
   verticalDegrees,
   horizontalDegrees:horizontalFieldOfViewDegrees(verticalDegrees,aspect),
   aspect,
   humanViewReference:'display central perspective, not full binocular visual field'};
}
