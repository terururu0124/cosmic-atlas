/* 深宇宙天体の実写真(地球の方向から眺めたときに3Dモデルと入れ替わる)。
   w: 写真の横幅(度)、asp: 縦/横、rot: 北が上から左へ何度傾いているか、ra/dec: 写真の中心(時・度。ないときは天体の位置を中心とする)。gain: 明るさの調整。
   ring/rf: ブラックホール写真の光の輪の大きさ(シュワルツシルト半径の何倍か/画像幅に対する割合)。
   画像はいずれも CC BY 4.0。cr は各機関が指定するクレジット表記 */
window.PHOTOS = {
 "m31": {
  "f": "dso/m31.jpg",
  "rot": -120.3,
  "asp": 0.3633,
  "cr": "KPNO/NOIRLab/NSF/AURA/Adam Block",
  "src": "NOIRLab noao-m31fsqblock",
  "url": "https://noirlab.edu/public/images/noao-m31fsqblock/",
  "w": 2.704
 },
 "m33": {
  "f": "dso/m33.jpg",
  "rot": -0.2,
  "asp": 1.0204,
  "cr": "T.A.Rector (NRAO/AUI/NSF and NOIRLab/NSF/AURA) and M.Hanna (NOIRLab/NSF/AURA)",
  "src": "NOIRLab noao-m33_opt",
  "url": "https://noirlab.edu/public/images/noao-m33_opt/",
  "w": 0.95667
 },
 "pleiades": {
  "f": "dso/pleiades.jpg",
  "rot": -90.7,
  "asp": 0.73,
  "cr": "NOIRLab/NSF/AURA/T.A. Rector (University of Alaska Anchorage), R. Cool (University of Arizona) and WIYN",
  "src": "NOIRLab noao-m45",
  "url": "https://noirlab.edu/public/images/noao-m45/",
  "w": 1.14467,
  "ra": 3.770292,
  "dec": 24.11007
 },
 "carina": {
  "f": "dso/carina.jpg",
  "rot": -0.0,
  "asp": 1.0734,
  "cr": "ESO. Acknowledgement: VPHAS+ Consortium/Cambridge Astronomical Survey Unit",
  "src": "ESO eso1250a",
  "url": "https://www.eso.org/public/images/eso1250a/",
  "w": 1.03033,
  "ra": 10.751583,
  "dec": -59.86324,
  "gain": 0.9
 },
 "helix": {
  "f": "dso/helix.jpg",
  "rot": 0.1,
  "asp": 0.9258,
  "cr": "ESO",
  "src": "ESO eso0907a",
  "url": "https://www.eso.org/public/images/eso0907a/",
  "w": 0.467,
  "ra": 22.494047,
  "dec": -20.83717
 },
 "eagle": {
  "f": "dso/eagle.jpg",
  "rot": 0.0,
  "asp": 1.0,
  "cr": "ESO",
  "src": "ESO eso0926a",
  "url": "https://www.eso.org/public/images/eso0926a/",
  "w": 0.53467,
  "ra": 18.313336,
  "dec": -13.81995,
  "gain": 0.85
 },
 "cena": {
  "f": "dso/cena.jpg",
  "rot": -0.0,
  "asp": 1.053,
  "cr": "ESO/WFI (Optical); MPIfR/ESO/APEX/A.Weiss et al. (Submillimetre); NASA/CXC/CfA/R.Kraft et al. (X-ray)",
  "src": "ESO eso0903a",
  "url": "https://www.eso.org/public/images/eso0903a/",
  "w": 0.3785,
  "ra": 13.424361,
  "dec": -43.01932
 },
 "ngc253": {
  "f": "dso/ngc253.jpg",
  "rot": -0.0,
  "asp": 0.7905,
  "cr": "ESO/INAF-VST Acknowledgement: A. Grado/L. Limatola/INAF-Capodimonte Observatory",
  "src": "ESO eso1152a",
  "url": "https://www.eso.org/public/images/eso1152a/",
  "w": 0.67633,
  "ra": 0.792542,
  "dec": -25.28828
 },
 "omegacen": {
  "f": "dso/omegacen.jpg",
  "rot": 0.0,
  "asp": 1.0,
  "cr": "ESO/INAF-VST/OmegaCAM. Acknowledgement: A. Grado, L. Limatola/INAF-Capodimonte Observatory",
  "src": "ESO eso1119b",
  "url": "https://www.eso.org/public/images/eso1119b/",
  "w": 0.848,
  "ra": 13.446464,
  "dec": -47.47954
 },
 "m104": {
  "f": "dso/m104.jpg",
  "rot": -4.8,
  "asp": 0.5918,
  "cr": "ESA/Hubble & NASA, K. Noll",
  "src": "ESA/Hubble heic2506a",
  "url": "https://esahubble.org/images/heic2506a/",
  "w": 0.159,
  "ra": 12.666478,
  "dec": -11.62133
 },
 "m81": {
  "f": "dso/m81.jpg",
  "rot": 114.0,
  "asp": 0.6719,
  "cr": "NASA, ESA and the Hubble Heritage Team (STScI/AURA). Acknowledgment: A. Zezas and J. Huchra (Harvard-Smithsonian Center for Astrophysics)",
  "src": "ESA/Hubble heic0710a",
  "url": "https://esahubble.org/images/heic0710a/",
  "w": 0.31417,
  "ra": 9.926072,
  "dec": 69.07226
 },
 "m82": {
  "f": "dso/m82.jpg",
  "rot": 50.1,
  "asp": 0.7788,
  "cr": "NASA, ESA and the Hubble Heritage Team (STScI/AURA). Acknowledgment: J. Gallagher (University of Wisconsin), M. Mountain (STScI) and P. Puxley (NSF).",
  "src": "ESA/Hubble heic0604a",
  "url": "https://esahubble.org/images/heic0604a/",
  "w": 0.13183,
  "ra": 9.931944,
  "dec": 69.68171
 },
 "m101": {
  "f": "dso/m101.jpg",
  "rot": 89.9,
  "asp": 1.0079,
  "cr": "T.A. Rector (University of Alaska Anchorage) and H. Schweiker (WIYN and NOIRLab/NSF/AURA)",
  "src": "NOIRLab noao-m101ubviha",
  "url": "https://noirlab.edu/public/images/noao-m101ubviha/",
  "w": 0.5275
 },
 "m13": {
  "f": "dso/m13.jpg",
  "rot": 1.2,
  "asp": 1.0,
  "cr": "ESA/Hubble, Digitized Sky Survey 2. Acknowledgement: D. De Martin",
  "src": "ESA/Hubble heic2108b",
  "url": "https://esahubble.org/images/heic2108b/",
  "w": 0.66667,
  "ra": 16.695244,
  "dec": 36.44931
 },
 "crab": {
  "f": "dso/crab.jpg",
  "rot": 0.0,
  "asp": 1.0,
  "cr": "NASA, ESA and Allison Loll/Jeff Hester (Arizona State University). Acknowledgement: Davide De Martin (ESA/Hubble)",
  "src": "ESA/Hubble heic0515a",
  "url": "https://esahubble.org/images/heic0515a/",
  "w": 0.10683,
  "ra": 5.575703,
  "dec": 22.01524
 },
 "orion": {
  "f": "dso/orion.jpg",
  "rot": 0.0,
  "asp": 1.0,
  "cr": "NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team",
  "src": "ESA/Hubble heic0601a",
  "url": "https://esahubble.org/images/heic0601a/",
  "w": 0.5005,
  "ra": 5.586036,
  "dec": -5.41398
 },
 "m87": {
  "f": "dso/m87.jpg",
  "rot": -0.0,
  "asp": 1.0122,
  "cr": "ESO",
  "src": "ESO eso1907b",
  "url": "https://www.eso.org/public/images/eso1907b/",
  "w": 0.11533,
  "ra": 12.513692,
  "dec": 12.39149
 },
 "m51": {
  "f": "dso/m51.jpg",
  "rot": -91.9,
  "asp": 0.6938,
  "cr": "NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA)",
  "src": "ESA/Hubble heic0506a",
  "url": "https://esahubble.org/images/heic0506a/",
  "w": 0.15933,
  "ra": 13.497872,
  "dec": 47.21317
 },
 "m87bh": {
  "f": "dso/m87bh.jpg",
  "rot": 0.0,
  "asp": 0.5825,
  "cr": "EHT Collaboration",
  "src": "ESO eso1907a",
  "url": "https://www.eso.org/public/images/eso1907a/",
  "ring": 2.75,
  "rf": 0.075
 },
 "sgra": {
  "f": "dso/sgra.jpg",
  "rot": 0.0,
  "asp": 1.0,
  "cr": "EHT Collaboration",
  "src": "ESO eso2208-eht-mwa",
  "url": "https://www.eso.org/public/images/eso2208-eht-mwa/",
  "ring": 2.5,
  "rf": 0.24,
  "gain": 0.8
 },
 "ring": {
  "f": "dso/ring.jpg",
  "rot": 11.7,
  "asp": 1.0,
  "cr": "NASA, ESA, and C. Robert O’Dell (Vanderbilt University).",
  "src": "ESA/Hubble heic1310a",
  "url": "https://esahubble.org/images/heic1310a/",
  "w": 0.035,
  "ra": 18.893114,
  "dec": 33.02893
 }
};
