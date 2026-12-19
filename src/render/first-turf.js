// Linear turf and sand colours in sun and under the canopy. Distances
// and directions here use the same pin-relative axes as the sand lips.
export const approachColor=`
    if(local.y> -113.){
      float x=local.x,z=local.y;
      float blend=smoothstep(-113.,-103.,z)*(1.-smoothstep(31.,55.,abs(x)));
      float behind=smoothstep(15.,32.,z);
      float sandCover=1.-band(trap,0.);
      float newGrass=green+.092*noise+.077*mottling;
      float greenCut=1.-smoothstep(-.087,.096,newGrass);
      // At the front the mower cuts a bright strip through the shaded
      // collar. The green itself and the slope grid still end at the lip.
      float frontPass=smoothstep(-3.7,-.96,x)*(1.-smoothstep(-.14,1.96,x));
      frontPass*=1.-smoothstep(-13.06,-10.84,z);
      float shadeCut=1.-smoothstep(-.21,.17,newGrass-1.13*frontPass);
      float shortCut=1.-smoothstep(.73,1.43,newGrass);
      float fringe=shortCut-greenCut;
      float mown=1.-rough;
      float longCut=band(cut,2.1);
      vec2 eye=cameraPosition.xz-cup.xz;
      float range=length(eye);
      float cameraAcross=dot(eye,vec2(.844,.537));
      float cameraAlong=dot(eye,vec2(.537,-.844));
      float fromBack=smoothstep(1.,6.4,cameraAlong)*(1.-smoothstep(11.,19.,range));
      float close=(1.-smoothstep(25.,39.,range))*(1.-smoothstep(5.,13.,cameraPosition.y-cup.y));
      float viewGain=close*chipExposure*smoothstep(8.,14.,range);
      viewGain*=1.-smoothstep(5.4,10.8,cameraPosition.y-cup.y);
      float chipFollow=close*(1.-chipExposure);

      // Long diagonal shade from the grove. The stretched texture is
      // fixed to the ground so that the small openings stay put in motion.
      vec2 branchUv=vec2(x-.57*z,z*.31+x*.22);
      float leaf=texture2D(turf,branchUv*.062).g-.378;
      float boughs=texture2D(turf,branchUv*.022+vec2(.46,.18)).r-.431;
      float spray=3.9*boughs+1.86*leaf+.89*mottling;
      float mottled=clamp(.49+4.*boughs+5.5*leaf+1.9*noise,0.,1.);
      float dapples=.5+.5*sin(3.7*branchUv.x+.28*z+3.5*spray);
      float greenEdge=z-1.54-.51*x+.046*min(0.,x)*min(0.,x)+.7*spray;
      greenEdge+=1.67*smoothstep(0.,4.,-x)*(1.-smoothstep(7.,11.,-x));
      // Along the front of the green, looking low across the blades
      // brightens the thin band outside full shade.
      float glancing=1.-smoothstep(1.5,4.3,cameraPosition.y-cup.y);
      float shoulderLight=.41+.74*smoothstep(.0,3.,-x);
      shoulderLight*=1.-smoothstep(7.,9.8,-x);
      shoulderLight*=1.-smoothstep(.5,4.,x);
      greenEdge+=viewGain*(.86+.43*glancing)*shoulderLight;
      float openGreen=smoothstep(-2.1,1.66,greenEdge);
      float finger=1.-smoothstep(.09,1.51,abs(z-1.16*x-3.48+.44*spray));
      float tip=smoothstep(3.,7.,-x)*(1.-smoothstep(9.,12.,-x));
      openGreen*=1.-.54*finger*tip;
      float west=max(-16.9,min(-7.52,-13.27+.67*z));
      float westLight=smoothstep(-1.55,1.33,x-west+1.47*spray);
      westLight*=smoothstep(-15.7,-12.61,z+.33*min(0.,x+13.)+spray);
      float spur=1.-smoothstep(.11,1.34,abs(x-1.78-.66*(z+9.)+.57*spray));
      float shaft=1.-smoothstep(.63,2.85,abs(x-.78*(z+18.)+spray));
      float glimmer=spur*(.046+.116*mottled)*smoothstep(-14.,-8.,z)*(1.-smoothstep(-8.,-4.,z));
      float haze=.009*smoothstep(-25.,-11.,z)*(1.-smoothstep(-13.,-9.,z));
      glimmer+=haze*(.69+.58*mottled)*(1.-smoothstep(1.,4.,abs(x+.36-.55*(z+12.))));
      float opening=smoothstep(-39.,-25.,z)*(1.-smoothstep(-21.,-13.,z));
      glimmer=max(glimmer,shaft*opening*(.12+.34*mottled));
      float streak=1.-smoothstep(.89,2.29,abs(x+13.38-.22*(z+20.)+spray));
      float gap=streak*smoothstep(-25.,-21.,z)*(1.-smoothstep(-18.,-14.6,z));
      float leftGap=gap*(.084+.21*mottled+.46*dapples);
      float rim=10.19+.41*max(z+2.,0.)+1.04*smoothstep(2.4,6.6,-z);
      float upper=smoothstep(-1.01,1.29,x-rim+spray);
      float nearEdge=5.75+.39*max(z+10.,0.)+.61*max(-z-12.,0.);
      float lower=smoothstep(-.62,.92,x-nearEdge+spray);
      lower*=smoothstep(-.93,1.32,z+16.86-.71*abs(x-8.33)+spray);
      float sunlit=max(openGreen*westLight,mix(lower,upper,smoothstep(-8.,-5.3,z)));
      sunlit=max(sunlit,max(glimmer,leftGap));

      // The approach gets direct light in two gaps between the trees,
      // one near the wedge and one running along the gallery ropes.
      float onRight=smoothstep(10.7,14.5,x+spray);
      float windowOffset=x-.57*(z+27.)-11.42;
      float pathLight=(1.-smoothstep(1.14,3.4,abs(windowOffset+1.5*spray)))*smoothstep(-47.,-36.,z);
      float laneEdge=.56*(z+85.)+2.42-.18*min(0.,z+86.)*min(0.,z+86.);
      float lane=smoothstep(-1.61,1.91,x-laneEdge+1.4*spray);
      float sunAlong=max(onRight,max(.61*pathLight,lane));
      float hillside=smoothstep(-49.,-37.,z)*(1.-smoothstep(-32.,-24.,z));
      sunAlong=max(sunAlong,hillside*.54*(1.-smoothstep(-9.,-4.,x+spray)));
      float slopeGap=1.-smoothstep(.25,2.66,abs(x-.98*(z+22.)+spray));
      sunAlong=max(sunAlong,.23*slopeGap*smoothstep(-42.,-32.,z));
      sunlit=max(sunlit*smoothstep(-45.,-26.,z),sunAlong*(1.-smoothstep(-21.,-10.,z)));
      float bankShade=1.-smoothstep(-20.,-9.,x+.14*z+spray);
      sunlit*=1.-bankShade*.86*smoothstep(2.,12.,z);
      sunlit=max(sunlit,.84*smoothstep(16.,19.8,z+spray)*smoothstep(-11.,-9.3,x+spray));

      // The low reverse view looks into the sun. Grazing rays catch
      // the tips of the short blades beyond the main tree shadows.
      if(fromBack>.0){
        float bend=max(0.,x-1.1);
        float rimLight=z-.87-.69*x-.92*bend*bend-1.52*min(0.,x+.1);
        float spread=1.96+.56*smoothstep(.6,2.,-x);
        float sheen=smoothstep(-.79*spread,1.21*spread,rimLight+1.04*spray);
        float shafts=x-.34*z+.89*spray;
        float slit=1.-smoothstep(1.19,4.72,abs(shafts-1.83));
        float twigs=1.-smoothstep(.09,.47,abs(shafts-.67));
        twigs=max(twigs,1.-smoothstep(.06,.28,abs(shafts+.04)));
        float bankSun=slit*(.69+.31*mottled)*(1.-.69*twigs);
        bankSun=max(bankSun,.41*(1.-smoothstep(.07,.76,abs(shafts+1.29))));
        bankSun*=smoothstep(-47.,-31.,z)*(1.-smoothstep(-14.,-10.,z));
        float backlight=mix(bankSun,sheen,shortCut);
        sunlit=mix(sunlit,backlight,fromBack*smoothstep(-58.,-32.,z));
      }

      // Contrasting blade lengths and subtly reversed mowing passes.
      float across=x+.052*z+.21*sin(.043*z);
      float mow=.73*sin(across*.88)+.27*sin(across*1.73);
      float stubble=1.75*grain+1.62*blade+1.33*noise+1.86*mottling+1.75*broad;
      float tufts=1.94*grain+1.79*blade+2.13*noise+2.72*mottling+2.17*broad;
      float wedge=1.-smoothstep(-77.,-55.,z);
      vec3 grassSun=mix(vec3(.115,.146,.023),vec3(.079,.108,.014),longCut);
      vec3 grassShade=mix(vec3(.009,.017,.004),vec3(.0053,.0129,.0025),longCut);
      grassSun=mix(grassSun,vec3(.159,.203,.034)*(1.+.067*mow),mown);
      grassShade=mix(grassShade,vec3(.009,.022,.0082)*(1.+.049*mow),mown);
      float colour=smoothstep(-37.,-16.,z);
      grassShade*=mix(vec3(1.),vec3(1.85,1.72,1.04),colour);
      grassSun=mix(grassSun,vec3(.245,.299,.047),fringe);
      grassShade=mix(grassShade,vec3(.015,.035,.0077),shortCut);
      float front=1.-smoothstep(-13.,4.,z);
      grassSun=mix(grassSun,vec3(.407,.465,.132)*(1.+.018*mow-.16*front),greenCut);
      grassShade=mix(grassShade,vec3(.023,.058,.015)*(1.-.14*front*front),shadeCut);
      float shoulder=smoothstep(2.1,6.,-x)*smoothstep(-2.4,.41,newGrass);
      grassShade*=1.-.26*shoulder;
      float acrossLane=smoothstep(-6.,3.9,x+.45*mow);
      vec3 fairGain=mix(vec3(.47,.54,.39),vec3(.96,.931,.74),acrossLane);
      float grazingAngle=1.-smoothstep(.18,.79,normalize(cameraPosition-vTerrain).y);
      fairGain*=.89-.22*grazingAngle*(1.-smoothstep(-105.,-98.,z));
      float downrange=smoothstep(.34,1.61,cameraAcross)*smoothstep(86.,103.,range);
      fairGain*=1.-.39*downrange;
      grassSun*=mix(vec3(1.),fairGain,wedge);
      // The bright fairway fills more of the camera at the beginning
      // of the survey. Exposure rises as it turns towards the left bank.
      float elevated=smoothstep(8.,14.,cameraPosition.y-cup.y);
      float survey=elevated*(1.-smoothstep(-.2,2.92,-cameraAcross));
      float overhead=smoothstep(15.,29.,cameraPosition.y-cup.y);
      float exposure=mix(1.-.213*smoothstep(39.,59.,range),.766,survey);
      exposure=mix(1.,exposure,smoothstep(-71.,-48.,z));
      vec3 sunGain=exposure*mix(vec3(1.),vec3(1.34,1.29,1.61),viewGain);
      vec3 shadeGain=mix(vec3(1.),vec3(1.51,1.46,1.72),viewGain);
      shadeGain*=1.-.11*survey*smoothstep(-47.,-31.,z);
      sunGain*=1.-.31*chipFollow-.34*fromBack;
      shadeGain*=1.-.45*chipFollow-.21*fromBack;
      // Bounce from the neighbouring short grass lifts the banks in
      // shadow. The longer collar absorbs more light than the green.
      float bounce=smoothstep(-53.,-25.,z)*(1.-shortCut)*(1.-fromBack);
      grassShade+=vec3(.009,.016,.004)*bounce*(1.-.38*survey);
      shadeGain*=1.+.2*elevated*(1.-survey)+.19*fromBack;
      sunGain*=1.-.079*survey*greenCut-.069*overhead*greenCut;
      sunGain*=1.-fringe*elevated*(.32+.18*survey);
      float falloff=.3*smoothstep(7.8,14.,z)+.21*smoothstep(5.8,10.7,-x)+.16*smoothstep(2.3,5.,x);
      sunGain*=1.-viewGain*shortCut*min(.48,falloff+.051*(1.-glancing));
      shadeGain*=1.-viewGain*shadeCut*.16*(1.-glancing);
      float frontShade=smoothstep(10.7,14.1,-z)*viewGain;
      float edgeShade=max(.31*smoothstep(2.6,5.1,-x),.35*(1.-shadeCut));
      shadeGain*=1.-frontShade*(.055+.89*edgeShade);
      float glint=1.-smoothstep(.071,.249,normalize(cameraPosition-vTerrain).y);
      vec3 reflection=mix(vec3(.812,.907,.735),vec3(1.42,1.344,1.25),glint);
      sunGain*=mix(vec3(1.),reflection,fromBack);
      vec3 turfLight=mix(grassShade*shadeGain,grassSun*sunGain,sunlit);
      float twilight=fromBack*(1.-greenCut)*smoothstep(-54.,-26.,z);
      turfLight+=twilight*mix(vec3(.018,.028,.008),vec3(.064,.046,.015),smoothstep(1.,8.,-x));
      float crest=1.-smoothstep(.14,.49,abs(vTerrain.y-cup.y-1.42+.32*spray));
      crest*=smoothstep(5.8,8.3,-x)*(1.-smoothstep(9.3,11.5,-x));
      turfLight+=vec3(.079,.059,.019)*crest*twilight;
      float textureGain=mix(tufts,stubble,mown);
      textureGain=mix(textureGain,.76*stubble,shortCut);
      textureGain=mix(textureGain,.29*stubble+.073*tufts+.57*broad,mix(shadeCut,greenCut,sunlit));
      textureGain+=frontShade*(1.-shadeCut)*(.56*grain+.47*noise);
      textureGain+=fromBack*greenCut*(.64*grain+.45*blade+.17*noise);
      turfLight*=max(.43,1.+textureGain)*mix(vec3(1.),1.+dry*vec3(.68,-.09,.86),1.-.77*greenCut);
      turfLight*=1.-.11*(1.-smoothstep(-1.7,2.1,newGrass))*(1.-greenCut)*sunlit;
      turfLight*=1.-.35*(1.-sunlit)*bankShade;
      float pathCover=1.-band(path,0.);
      turfLight=mix(turfLight,vec3(.164,.125,.097)*(.26+.74*sunlit)*(1.+grain),pathCover);

      // Rake grooves follow the long direction of each bunker. A narrow
      // damp strip darkens the sand where it meets the overhanging sod.
      float rakeAcross=x+.023*z*z+.19*sin(z*1.37)+.1*sin(x*.72);
      float grooves=sin(114.*rakeAcross)*(1.-smoothstep(.016,.074,fwidth(rakeAcross)));
      float rimGlare=viewGain*(1.-glancing)*smoothstep(4.,6.3,x)*smoothstep(-8.,-4.3,z);
      vec3 sandColor=mix(vec3(.153,.223,.268),vec3(.792,.764,.666),max(sunlit,.74*rimGlare));
      // Filter the cast shadows together at the shallow angle of the
      // wedge camera. The same pattern resolves into separate boughs above.
      float phase=2.73*z-1.47*x+.53*sin(1.54*x+.38*z)+2.17*spray;
      float merge=max(smoothstep(.82,2.31,fwidth(phase)),1.-smoothstep(.046,.179,normalize(cameraPosition-vTerrain).y));
      float shaftGap=.11+.77*smoothstep(-.97,.99,cos(phase));
      float shaftEnds=smoothstep(-21.,-18.8,x)*(1.-smoothstep(-16.8,-12.2,x));
      float streaks=smoothstep(-76.,-70.,z)*(1.-smoothstep(-68.,-63.,z));
      float breaks=mix(shaftGap*shaftEnds*streaks,.29*exp(-.48*(z+68.)*(z+68.)),merge);
      vec3 underOak=mix(vec3(.033,.042,.051),vec3(.499,.403,.323),breaks);
      sandColor=mix(sandColor,underOak,1.-smoothstep(-55.,-38.,z));
      float sandSky=mix(1.11-.5*survey,.72,overhead);
      float sandSun=.95-.067*survey-.044*overhead;
      sandColor*=mix(1.,mix(sandSky,sandSun,sunlit),elevated);
      sandColor*=1.-.51*fromBack;
      sandColor*=1.+.88*(sandgrain.g-.45)+.68*grain+.049*grooves+.36*noise;
      vec3 localColor=mix(turfLight,sandColor,sandCover);
      localColor*=.72+.28*smoothstep(.0,.24,abs(trap));
      localColor*=1.-.19*(1.-smoothstep(-.02,.34,trap))*(1.-sandCover);

      // The adjoining fairway rolls away into the trees. Its ribbon of
      // bunkers follows the far edge, with a pair above the bend.
      if(behind>.0){
        vec2 fair=vec2(x-50.-.226*(z-72.)+.86*sin(z*.078),z-129.);
        vec2 corner=abs(fair)-vec2(6.4,64.);
        float fairEdge=length(max(corner,vec2(.0)))+min(max(corner.x,corner.y),0.)-9.4;
        float farSide=1.-smoothstep(-.19,.19,fairEdge+.4*broad);
        float elbow=length((local-vec2(67.7,79.8))*vec2(.76,.51));
        elbow=min(elbow,length((local-vec2(72.1,77.))*vec2(.8,.71)));
        elbow=min(elbow,length((local-vec2(72.,96.))*vec2(.91,.74)));
        elbow=min(elbow,length((local-vec2(79.1,123.))*vec2(.79,.39)));
        elbow=min(elbow,length((local-vec2(81.1,137.))*vec2(.77,.51)));
        elbow=min(elbow,length((local-vec2(50.1,147.))*vec2(.86,.52)));
        elbow=min(elbow,length((local-vec2(57.,162.))*vec2(.59,.55)));
        elbow=min(elbow,length((local-vec2(65.,175.))*vec2(.65,.49)));
        elbow=min(elbow,length((local-vec2(70.,181.))*vec2(.68,.57)));
        float offCourse=1.-smoothstep(3.65,4.13,elbow+broad*12.);
        float woodland=-7.8+24.9*smoothstep(40.,101.,z)-32.*smoothstep(110.,147.,z);
        float leaves=.72*sin(z*.56+spray)+.47*sin(z*1.12)+21.*broad+4.7*spray;
        float shadow=1.-smoothstep(-3.4,2.,x-woodland+leaves);
        vec3 bank=mix(vec3(.174,.229,.031),vec3(.298,.347,.079),farSide);
        bank=mix(bank,vec3(.75,.76,.625),offCourse);
        bank*=1.+1.74*broad+1.78*mottling+.89*noise+.039*sin(.51*fair.x);
        // As the chase camera climbs, the visible side of each blade
        // turns away from the light. The closest rough darkens most.
        float sideLight=mix(.72,1.,smoothstep(22.,76.,z));
        sideLight*=1.-mix(.32,.23,farSide)*overhead;
        bank*=mix(sideLight,1.,max(.52*shadow,.75*offCourse));
        bank*=mix(vec3(1.),vec3(.126,.186,.32),shadow);
        localColor=mix(localColor,bank,behind*smoothstep(-11.,-3.,x));
        blend=max(blend,behind*smoothstep(-15.,-3.,x));
      }

      // Retain the Lambert material for moving shadows. Compensate for
      // the low sun on steep faces to limit clipping in the pale sand.
      #if NUM_DIR_LIGHTS > 0 && NUM_HEMI_LIGHTS > 0
        vec3 normalWorld=normalize((vec4(vNormal,0.)*viewMatrix).xyz);
        float nl=max(.0,dot(normalWorld,lightDir));
        float slopeDetail=mix(.47,.19,max(sandCover,shortCut));
        float cosine=mix(nl,lightDir.y,slopeDetail);
        vec3 sun=directionalLights[0].color*cosine;
        vec3 sky=hemisphereLights[0].skyColor;
        localColor*=3.141593/(sun+sky);
      #endif
      localColor*=1.-.39*(1.-groundShadow)*max(onRight,behind);
      float leftBank=(1.-smoothstep(-33.,-18.,x+spray))*smoothstep(-42.,-25.,z);
      blend=max(blend,leftBank);
      base=mix(base,localColor,blend);
      canopy=mix(canopy,1.,blend);
    }
`

export const firstGrid=`
      // Use the ball-to-cup axis throughout the read, including the
      // backswing. Aiming changes the camera without moving the grid.
      vec2 forward=dot(gridForward,gridForward)>.5?gridForward:vec2(.537,-.844);
      vec2 right=vec2(-forward.y,forward.x);
      vec2 axisUV=vec2(dot(rel,right),dot(rel,forward));
      // The one-yard putt grid tightens across the slope compared
      // with the wider cells used to line up the chip and wedge.
      float yardage=distance(ball.xz,cup.xz)/.9144;
      vec2 cells=axisUV/vec2(.9144,1.143)+vec2(.519,.256);
      if(yardage>35.){
        cells=(axisUV+axisUV.yx*vec2(-.02,.006))/vec2(1.026,1.103)+vec2(.466,.32);
      }else if(yardage>10.){
        cells=(axisUV+axisUV.yx*vec2(.005,.04))/vec2(1.066,1.114)+vec2(.546,.175);
      }
      // Integrate each line over the pixel footprint in the flyover.
      vec2 footprint=max(fwidth(cells),vec2(.00001));
      vec2 reach=abs(fract(cells+.5)-.5);
      vec2 aa=1.-smoothstep(vec2(.01),vec2(.97),reach/footprint);
      float stroke=max(aa.x,aa.y);
      vec2 fall=vec2(dot(slope,right),dot(slope,forward));
      vec2 bead=abs(fract(cells-sign(fall)*fract(clock*.49))-.5);
      float dotDist=min(length(vec2(reach.x,bead.y)),length(vec2(reach.y,bead.x)));
      float point=1.-smoothstep(.006,.024+length(footprint)*.34,dotDist);
      float fade=1.-smoothstep(.126,.47,max(footprint.x,footprint.y));
      float shade=1.-smoothstep(.14,.41,base.g);
      float tint=smoothstep(.021,.051,length(fall));
      vec3 ink=mix(vec3(.79,1.04,.637),vec3(.96,.595,.142),tint);
      float coverage=(1.-smoothstep(-.66,.025,green))*showGrid*fade;
      float strength=mix(.084,.052,shade)+.008*(1.-smoothstep(2.,8.,cameraPosition.y-cup.y));
      base=mix(base,ink,coverage*(strength*stroke+point*mix(.079,.098,shade)));
`
