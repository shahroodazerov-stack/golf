// Angular samples of the two cloud layers on the inland holes.
const clouds = (high,low) => /* glsl */ `
  float cirrus(vec2 p) {
    float fade = 1. - smoothstep(.35, 1.28, length(p));
    float detail = texture2D(env, vec2(.142, .629) + p * vec2(.104, .043), ${high}).r;
    return fade * (.36 + .64 * detail);
  }

  float cumulus(vec2 p) {
    float fade = 1. - smoothstep(.45, 1.22, length(p));
    float detail = texture2D(env, vec2(.386, .655) + p * vec2(.044, .054), ${low}).r;
    return fade * (.23 + .77 * smoothstep(.093, .84, detail));
  }
`

// Morning haze on the first hole. Use angular coordinates so the cloud
// forms stay registered as the lens widens and the golfer follows the ball.
// The white tufts and low stratus use different parts of the sky panorama.
export const openingSky = /* glsl */ `
  uniform float chipExposure;
  uniform vec2 firstPin;

  ${clouds('2.', '2.65')}

  // Looking back up the hill, low sun catches a broken bank of
  // cumulus. Its longitude crosses the seam of the forward panorama.
  vec3 inlandSky(vec3 dir, float height) {
    vec2 a = vec2(atan(dir.x, dir.z), asin(clamp(dir.y, -1., 1.)));
    vec3 blue = vec3(.191, .341, .494) + vec3(.543, .486, .379)
      * exp(-height * vec3(3.71, 3.1, 2.4));
    float tufts = 1.26 * cumulus((a - vec2(-.038, .259)) / vec2(.092, .134))
                + 1.22 * cumulus((a - vec2(-.066, .191)) / vec2(-.083, .068))
                + 1.15 * cumulus((a - vec2(-.148, .155)) / vec2(.056, .045))
                + 1.08 * cumulus((a - vec2(-.238, .105)) / vec2(.092, .036))
                + .63 * cumulus((a - vec2(-.297, .092)) / vec2(-.075, .04));
    float veil = .64 * cirrus((a - vec2(-.344, .177)) / vec2(.279, .032))
               + .86 * cirrus((a - vec2(-.349, .075)) / vec2(.335, .026))
               + .42 * cirrus((a - vec2(-.692, .205)) / vec2(.287, .026));
    float glow = max(0., dot(dir, sun));
    return mix(blue, vec3(.941, .935, .896), min(tufts + veil, .93))
      + vec3(.116, .073, .041) * pow(glow, 11.);
  }

  vec3 openingDaylight(vec3 dir) {
    float height = max(0., dir.y);
    if (dir.z > .62) return inlandSky(dir, height);
    vec3 clear = vec3(.064, .129, .154) + vec3(.505, .569, .54)
      * exp(-height * vec3(6.55, 4.35, 1.89));
    vec3 bright = vec3(.231, .389, .533) + vec3(.59, .506, .36)
      * exp(-height * vec3(3.8, 2.83, 1.82));
    float nearGreen = 1. - smoothstep(24., 113., distance(cameraPosition.xz, firstPin));
    float lift = .163 * smoothstep(2., 8., cameraPosition.y);
    float exposure = min(1., nearGreen + lift) * (.166 + .834 * chipExposure);
    vec3 sky = mix(clear, bright, exposure);
    // Follow the same change of basis as the sun around the dogleg.
    float bend = smoothstep(.46, .815, sun.z);
    vec2 a = vec2(atan(dir.x, -dir.z) + .052 * bend,
                  asin(clamp(dir.y, -1., 1.)) + .052 * bend);
    sky += (1. - exposure) * (vec3(.026, .019, .005) * smoothstep(.33, .47, height)
      - vec3(.015, .007, .004) * (1. - smoothstep(.08, .37, a.x)));
    float thin = .13 * cirrus((a - vec2(.046, .091)) / vec2(.20, .025))
               + .283 * cirrus((a - vec2(.406, .081)) / vec2(.115, .018))
               + .46 * cirrus((a - vec2(.919, .133)) / vec2(.26, .023))
               + .322 * cirrus((a - vec2(.775, .052)) / vec2(.29, .022))
               + .145 * cirrus((a - vec2(.744, .408)) / vec2(.42, .105));
    float knots = .42 * cumulus((a - vec2(.752, .347)) / vec2(.031, .027))
                + .58 * cumulus((a - vec2(.902, .326)) / vec2(-.059, .041))
                + .66 * cumulus((a - vec2(1.052, .305)) / vec2(-.044, .037))
                + .39 * cumulus((a - vec2(1.077, .36)) / vec2(.025, .035));
    // Lower clouds and a faint band of haze run along the opposite
    // ridge, brightest in the chip from just in front of the green.
    knots += nearGreen * (.51 * cumulus((a - vec2(.838, .281)) / vec2(.038, .035))
                       + .48 * cumulus((a - vec2(1.015, .281)) / vec2(-.061, .052)));
    sky += vec3(.066, .029, .009) * nearGreen * exposure
      * smoothstep(.49, .86, a.x) * (1. - smoothstep(.042, .24, height));
    vec3 forwardSky = mix(sky, vec3(.856, .828, .809), clamp(thin + knots, 0., .85));
    if (dir.z < .27) return forwardSky;
    return mix(forwardSky, inlandSky(dir, height), smoothstep(.27, .62, dir.z));
  }
`

// Low, late sunlight on the fifteenth. The small rise in the visible
// disk is shared with the lens flare, independent of the shadow camera.
export const fifteenthSun = /* glsl */ `
  normalize(mix(mix(vec3(-.1094,.2435,-1.),vec3(-.0834,.2508,-1.),
    smoothstep(33.,281.,-cameraPosition.z)),mix(vec3(-.1283,.2229,-1.),vec3(-.102,.185,-1.),
    smoothstep(318.,352.,-cameraPosition.z)),smoothstep(291.,307.,-cameraPosition.z)))
`

export const fifteenthSky = /* glsl */ `
  ${clouds('.26', '.17')}
  vec3 fifteenthDaylight(vec3 dir) {
    float h = max(0., dir.y);
    float facing = 1. - smoothstep(-.87, -.14, dir.z);
    vec3 clear = vec3(.016, .064, .131) + vec3(.59, .612, .58)
      * exp(-h * vec3(5.3, 4.1, 2.58));
    clear += facing * vec3(.105, .163, .091) * exp(-2.2*h);
    clear += vec3(.012,.061,.076) * smoothstep(.03,.33,h) * (1.-facing);
    float elevation = asin(clamp(dir.y, -1., 1.));
    vec3 western = clear;
    if (dir.z > -.58) {
      vec2 a = vec2(atan(dir.x, dir.z), elevation);
      float side = .56 * cirrus((a - vec2(-.763, .114)) / vec2(.27, .034))
                 + .66 * cumulus((a - vec2(-1.806, .238)) / vec2(.082, .062))
                 + .52 * cumulus((a - vec2(-1.652, .212)) / vec2(.085, .037))
                 + .27 * cirrus((a - vec2(-.227, .119)) / vec2(.368, .029))
                 + .34 * cirrus((a - vec2(-1.096, .28)) / vec2(.149, .049))
                 + .38 * cirrus((a - vec2(-1.3, .336)) / vec2(.318, .028))
                 + .67 * cumulus((a - vec2(-1.41, .228)) / vec2(-.072, .055))
                 + .55 * cumulus((a - vec2(-1.51, .197)) / vec2(.097, .062));
      western = mix(clear, vec3(.673, .624, .545), min(side, .79));
      if(dir.z > -.26) return western;
    }
    float shift = .053 - .019 * smoothstep(22., 292., -cameraPosition.z);
    vec2 a = vec2(atan(dir.x, -dir.z), elevation - shift);
    float veil = .32 * cirrus((a - vec2(-.513, .183)) / vec2(.147, .03))
               + .49 * cirrus((a - vec2(-.062, .26)) / vec2(.155, .05))
               + .56 * cirrus((a - vec2(.217, .249)) / vec2(.108, .043))
               + .32 * cirrus((a - vec2(.34, .209)) / vec2(.112, .032))
               + .79 * cirrus((a - vec2(-.286, .116)) / vec2(.186, .018))
               + .63 * cirrus((a - vec2(-.141, .077)) / vec2(.294, .016));
    float tufts = 1.14 * cumulus((a - vec2(-.457, .055)) / vec2(-.033, .036))
                + .78 * cumulus((a - vec2(.058, .06)) / vec2(.103, .034))
                + 1.29 * cumulus((a - vec2(.128, .084)) / vec2(.103, .038))
                + .97 * cumulus((a - vec2(.21, .099)) / vec2(-.137, .025))
                + 1.11 * cumulus((a - vec2(.306, .069)) / vec2(.078, .045));
    float scatter = (1. - smoothstep(.27, .61, abs(a.x - .03))) * smoothstep(.036, .242, h);
    clear += scatter * vec3(.117, .096, .075);
    vec3 sky = mix(clear, vec3(.838, .812, .777), min(veil + tufts, .85));
    float mist = facing * smoothstep(.305, .349, sun.y);
    sky = mix(sky, vec3(.872, .943, .931), .66 * mist) + .076 * mist * cirrus((a - vec2(-.404, .066)) / vec2(.318, .025));
    return mix(sky, western, smoothstep(-.58, -.26, dir.z));
  }
`

// A bank of low broken cloud stretches along the gallery on two.
// The sun and cloud bearings stay fixed throughout the reverse pan.
export const morningSky = /* glsl */ `
  ${clouds('2.', '2.15')}
  vec3 morningDaylight(vec3 dir, float r) {
    vec2 a = vec2(atan(dir.x, dir.z), asin(clamp(dir.y, -1., 1.)));
    vec3 blue = vec3(.076,.219,.367)+vec3(.621,.548,.46)*exp(-max(0.,dir.y)*vec3(5.46,4.83,4.2));
    float veil = .68 * cirrus((a - vec2(.347,.08)) / vec2(.26,.027))
               + .64 * cirrus((a - vec2(.062,.013)) / vec2(.34,.024))
               + .58 * cirrus((a - vec2(.015,.086)) / vec2(.36,.015))
               + .54 * cirrus((a - vec2(-.47,.253)) / vec2(.32,.049));
    float tufts = cumulus((a - vec2(.894,.189)) / vec2(.154,.085))
                + cumulus((a - vec2(.779,.138)) / vec2(.064,.062))
                + .88 * cumulus((a - vec2(.638,.174)) / vec2(.078,.04))
                + .84 * cumulus((a - vec2(.598,.289)) / vec2(.078,.061))
                + 1.29 * cumulus((a - vec2(1.162,.201)) / vec2(.247,.117));
    vec3 sky = mix(blue,vec3(.774,.767,.72),min(.82,veil+tufts));
    return sky + vec3(1.,.71,.368)*(.306*exp(-14.*r*r)+.82*exp(-12300.*r*r));
  }
`
