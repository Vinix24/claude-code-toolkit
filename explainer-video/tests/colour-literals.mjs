// The rule behind the no-literals test: components and scenes take colours, the font and
// the logo from the brand. This scanner finds what slips past that rule.

const NAMED = `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown
burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod
darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue
firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid
mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen
paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown
royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow
springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`
  .split(/\s+/)
  .filter(Boolean);

const NAMED_PATTERN = new RegExp(`(^|[^-\\w])(${NAMED.join("|")})(?![-\\w])`, "i");

const RULES = [
  { name: "hex colour", pattern: /#[0-9a-fA-F]{3,8}\b/g },
  { name: "colour function", pattern: /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\s*\(/g },
  { name: "literal font", pattern: /fontFamily\s*[:=]\s*["'`]/g },
  { name: "literal public file", pattern: /staticFile\(\s*["'`]/g },
];

const STRING_LITERAL = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g;

const lineOf = (source, index) => source.slice(0, index).split("\n").length;

/**
 * Findings in one TypeScript source: hex colours and colour functions anywhere, CSS colour
 * names inside string literals, literal font families and literal public files. Import
 * and export lines are blanked first, so module names never count.
 * @param {string} source
 * @returns {{line: number, rule: string, text: string}[]}
 */
export const scanSource = (source) => {
  const code = source.replace(/^\s*(import|export)\b[^;]*?\bfrom\s*["'][^"']+["'];?/gms, (m) => m.replace(/[^\n]/g, " "));
  const findings = [];
  for (const rule of RULES) {
    for (const m of code.matchAll(rule.pattern)) {
      findings.push({ line: lineOf(code, m.index), rule: rule.name, text: m[0] });
    }
  }
  for (const m of code.matchAll(STRING_LITERAL)) {
    if (NAMED_PATTERN.test(m[0].slice(1, -1))) {
      findings.push({ line: lineOf(code, m.index), rule: "named colour", text: m[0] });
    }
  }
  return findings;
};
