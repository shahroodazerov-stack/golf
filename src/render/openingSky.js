// Morning haze on the first hole. Use angular coordinates so the cloud
// forms stay registered as the lens widens and the golfer follows the ball.
// The white tufts and low stratus use different parts of the sky panorama.
export const openingSky = /* glsl */ `
  uniform float chipExposure;
  uniform vec2 firstPin;

  float cirrus(vec2 p) {
    float fade = 1. - smoothstep(.35, 1.28, length(p));
    float detail = texture2D(env, vec2(.142, .629) + p * vec2(.104, .043), 2.).r;
    return fade * (.36 + .64 * detail);
  }

  float cumulus(vec2 p) {
    float fade = 1. - smoothstep(.45, 1.22, length(p));
    float detail = texture2D(env, vec2(.386, .655) + p * vec2(.044, .054), 2.65).r;
    return fade * (.23 + .77 * smoothstep(.093, .84, detail));
  }

  // Looking back up the hill, low sun catches a broken bank of
  // cumulus. Its longitude crosses the seam of the forward panorama.
  vec3 inlandSky(vec3 dir, float height) {
    vec2 a = vec2(atan(dir.x, dir.z), asin(clamp(dir.y, -1., 1.)));
    vec3 blue = vec3(.114, .286, .455) + vec3(.525, .479, .394)
      * exp(-height * vec3(3.71, 3.1, 2.4));
    float tufts = 1.21 * cumulus((a - vec2(.219, .197)) / vec2(.117, .104))
                + 1.18 * cumulus((a - vec2(.178, .142)) / vec2(-.092, .067))
                + 1.08 * cumulus((a - vec2(.089, .108)) / vec2(.057, .044))
                + .77 * cumulus((a - vec2(.017, .071)) / vec2(.091, .04))
                + .52 * cumulus((a - vec2(-.052, .055)) / vec2(-.105, .034));
    float veil = .59 * cirrus((a - vec2(-.08, .142)) / vec2(.279, .027))
               + .89 * cirrus((a - vec2(-.146, .047)) / vec2(.38, .026));
    float glow = max(0., dot(dir, sun));
    return mix(blue, vec3(.881, .861, .806), min(tufts + veil, .93))
      + vec3(.204, .151, .104) * pow(glow, 21.);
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
    vec3 forwardSky = mix(sky, vec3(.856, .828, .809), clamp(thin + knots, 0., .85));
    if (dir.z < .27) return forwardSky;
    return mix(forwardSky, inlandSky(dir, height), smoothstep(.27, .62, dir.z));
  }
`
