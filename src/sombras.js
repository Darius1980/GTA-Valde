// (3.3.77, Darío: «corrige las sombras de los objetos, sombras direccionales suaves») sombras del sol suaves y estables.
//
// 1) Filtro suave con «endurecimiento de contacto»: cada píxel busca qué tapa el sol en su alrededor y, según la distancia
//    entre lo que tapa y el suelo, abre más o menos la penumbra. Pegado al objeto la sombra es nítida (los pies, una rueda,
//    el pie de una pared) y se va difuminando cuanto más lejos cae (la copa de un árbol, el alero de un tejado), como con el
//    sol de verdad. Sustituye el filtro PCF «suave» de three (siempre el mismo borde borroso de 2 píxeles).
// 2) El cuadro de sombras sigue al jugador con pasos de un píxel del mapa de sombras: antes se movía a saltos de medio
//    píxel y los bordes de las sombras «hervían» al andar o conducir. Se adelanta hacia donde mira la cámara, que es lo
//    que se ve.
// 3) Menos desplazamiento de profundidad (antes 16 cm): la sombra de la gente y de los coches salía despegada de los pies.
import * as THREE from 'three';

// Conos de muestras (disco de Vogel) girados por píxel con ruido: sin bandas y con pocas lecturas.
export function installSoftShadows({ mobile, mapSize, frustum, depthRange }) {
  const texelM = frustum / mapSize;                 // metros que cubre un píxel del mapa de sombras
  const sunSize = 0.022;                            // tamaño aparente del sol algo exagerado (≈1,3°) + luz del cielo
  const K = (sunSize / texelM).toFixed(4);          // píxeles de penumbra por metro entre objeto y suelo
  const maxR = mobile ? '5.0' : '9.0', minR = mobile ? '1.0' : '0.9';
  const BS = mobile ? 8 : 16, PS = mobile ? 10 : 18;
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const head = `
	#define SOFT_K ${K}
	#define SOFT_MINR ${minR}
	#define SOFT_MAXR ${maxR}
	#define SOFT_DEPTH ${depthRange.toFixed(1)}
	#define SOFT_BS ${BS}
	#define SOFT_PS ${PS}
	float softIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
	vec2 softVogel( int i, int n, float phi ) {
		float r = sqrt( ( float( i ) + 0.5 ) / float( n ) ), th = float( i ) * 2.39996323 + phi;
		return r * vec2( cos( th ), sin( th ) );
	}
	float softShadow( sampler2D shadowMap, vec2 shadowMapSize, vec4 shadowCoord ) {
		vec2 texel = 1.0 / shadowMapSize;
		float phi = softIGN( gl_FragCoord.xy ) * 6.2831853;
		// ¿qué tapa el sol alrededor y a qué altura?
		// (búsqueda con dibujo fijo, el mismo en todos los píxeles, más el centro: girada salían puntitos claros en el borde)
		float d0 = unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy ) );
		float sum = d0 < shadowCoord.z ? d0 : 0.0, cnt = d0 < shadowCoord.z ? 1.0 : 0.0;
		for ( int i = 0; i < SOFT_BS; i ++ ) {
			float d = unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy + softVogel( i, SOFT_BS, 0.0 ) * SOFT_MAXR * texel ) );
			if ( d < shadowCoord.z ) { sum += d; cnt += 1.0; }
		}
		if ( cnt < 0.5 ) return 1.0;
		// penumbra según los metros entre lo que tapa y quien recibe la sombra
		float dz = max( 0.0, shadowCoord.z - sum / cnt ) * SOFT_DEPTH;
		float r = clamp( SOFT_MINR + dz * SOFT_K, SOFT_MINR, SOFT_MAXR );
		float s = 0.0, zb = shadowCoord.z - r * 0.000012;
		for ( int i = 0; i < SOFT_PS; i ++ ) s += texture2DCompare( shadowMap, shadowCoord.xy + softVogel( i, SOFT_PS, phi ) * r * texel, zb );
		return s / float( SOFT_PS );
	}
`;
  const a = chunk.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), b = chunk.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', a);
  const fn = chunk.indexOf('float getShadow(');
  if (a < 0 || b < 0 || fn < 0) { console.warn('sombras suaves: three cambió el código de sombras, se dejan las de siempre'); return false; }
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, fn) + head + chunk.slice(fn, a) +
    '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )\n\t\t\tshadow = softShadow( shadowMap, shadowMapSize, shadowCoord );\n\t\t' + chunk.slice(b);
  return true;
}

// Coloca el sol (y su cuadro de sombras) alrededor del jugador, adelantado hacia donde mira la cámara y con el centro
// encajado en la rejilla de píxeles del mapa de sombras, para que las sombras no tiemblen al moverse.
const _c = new THREE.Vector3(), _f = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
export function placeSun(sun, target, dir, camera) {
  const sc = sun.shadow.camera, half = (sc.right - sc.left) / 2, texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
  camera.getWorldDirection(_f); _f.y = 0;
  const fl = _f.length(); _c.copy(target); if (fl > 1e-3) _c.addScaledVector(_f, half * 0.35 / fl);
  // ejes del sol igual que Matrix4.lookAt (z hacia el sol, x = up × z, y = z × x)
  _z.copy(dir).normalize(); _x.crossVectors(UP, _z); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x);
  const u = _c.dot(_x), v = _c.dot(_y);
  _c.addScaledVector(_x, Math.round(u / texel) * texel - u).addScaledVector(_y, Math.round(v / texel) * texel - v);
  sun.target.position.copy(_c); sun.position.copy(_c).addScaledVector(_z, 200);
}
