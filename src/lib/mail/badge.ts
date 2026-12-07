// The Maximo mark for e-mail: the app's own icon (public/icon.svg) as a PNG.
//
// A mail client does not draw SVG, and a picture linked from the site is
// hidden until the reader allows pictures. So the mark travels INSIDE the
// message (an inline part, named by this id) and shows as the message opens.
// 120 px square, shown at 40: sharp on a phone. Made from the icon's own
// path; to remake it, rasterise public/icon.svg at 120 px.

export const MAIL_BADGE_CID = "maximo-badge";

export const MAIL_BADGE_PNG_BASE64 = [
  "iVBORw0KGgoAAAANSUhEUgAAAHgAAAB4CAMAAAAOusbgAAAAYFBMVEX/0x/9zyD6zSD4zCH3yiH2yiH1yiH1ySH0ySH0yCHzyCHz",
  "xyHyxyLkvCTKqCiJdzJuYjdlWzhcVDpIRT1CQD5BQD5BPz5APz5APj4/Pj4+Pj49PD45Oj83OD82N0AyNECxyndCAAAEGklEQVR4",
  "2u2a2bqjKhBGVZyPGOc55v3fskGUIaj99ZHafdHUzc6OyPInUEUVOuNfMseCLdiCLdiCLdiCLdiC/11wp1h/17RX2z4Dz2/Flhty",
  "v6htpyfguS4rycpqviT3c6W0rerp/4PbtXB8xM13cT0PV9wau0rb8t09AbtRICx1Xp/mvGnzeTn/SU1DzxB4+xN7uJ0uBXsRb2gQ",
  "jMJbyVRwugGRUbCfYkQ/xC4+Vzw1THCIcOwbVfzKNinJuWQuGOGXFxoEx06Zbz3Hbn66lgfsxttPkRdOYhZcHp+KtbkUHHiVYbBb",
  "fPKtx4RI1joc5vwQTB7BNLjY+qYf1/Zb8C4z8oqPccXrkrsJU/XdY78wwYmTL6tx8PvoMnLLVemyIVdidkW0Mqi4ET+kOtbdm40F",
  "/fkbgKEWUxcpffJGCZ3wEOBx5ItVdiLtKi1xCHArJAeVWFLdu/Qi7tRAwNwhK5IbLpi6cRjwITn00+pwnN1SISlWw4CHI+hK0bH5",
  "MMGRhxsAxRHrhktGWc0kE8EsDO7PQu+IzYPpPgMpkiXB9TyCgbnkiEimG85+qTI/lJ4ECtwvdYYkkHgQvD0IGFiQ6NAO23MoQw8G",
  "JmObiskkjzybbGBgZfmM2lwDBJP1wzf363o4lOxwKHBgIdnFY625UEAwCQqHjyz2oOFHPGgAgnkYJL+yHjMMgpOIWKKAy/1LhOjf",
  "OEKVdLFwU3oxRg/BjucS8xypG7LV2b/dr+Vip83vcJ1H4HeJd5NCP+kcKyYhyHCc3PGkBqLmpEMrah3toJYJzNRALtL/23/NVH3m",
  "3VTSNEs29b+/44/BXb1bp9ZkZGuUugi/o38AliZXeTe51rNrTyYXXRzII4aU5bTk7FtmSM4s+B2eA+BACsWBRPHXRTMORHeZ3eEy",
  "3Ry7u8tcAVzmSZBgmYMIEoH/E0FCpEp4bn4wLEpRkW8EAj8+JP/I1qcdZ20nAAYmO58w0DZ7JLOogDd7SuYw6JkF3IZezRy0/S14",
  "CuOxyrW2o4dK2rTM4ftJgMB65rCNPWCayhJzfS6pmcUMXorgq4etLx+4FDHo/kLNLPpphC03UQ/ZS+UmJLsUgALbabVJKbDNI2xJ",
  "0a/kPruVV9iKD8hQT6cVRbEziGGKqMv6OqrhX12eFpcNKr6qGrNCeQJWKP+Iarh2NCBq6AXAmQRXpXd4nA3Qn9/88Y8TXZyFMB++",
  "S66Mg+8PvKYc5sAriF4sCG1r9e6IL3uh0PChZrh7p9OT66ljm/sA4RjiGDf56WPcINxnFr5oOdDNfWz04DrwhcX3R/WJ1DR4Cvay",
  "lFuGtvL/eXWCBGtfapv6T8DjVFfqKxZ3r2N8tW0evI5ByIti8+0LKKo9egGFdKeaoaajfbvJgi3Ygi3Ygi3Ygi3YgiHsFwqCzY1q",
  "sSnaAAAAAElFTkSuQmCC",
].join("");
