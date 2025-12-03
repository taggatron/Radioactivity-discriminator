# Radiation Penetration Simulator

An interactive, modern web app that visualizes the penetrating abilities of alpha (α), beta (β), and gamma (γ) radiation through various materials, with a simulated Geiger counter and animated particles.

## Features
- Choose radiation type: alpha, beta, gamma
- Select shielding material and thickness
- Adjust source strength and detector distance
- Animated particle beams and a responsive meter needle
- WebAudio-based Geiger counter clicks, rate linked to counts per second

## Run Locally
Open `index.html` directly in your browser, or serve the folder:

```sh
# macOS zsh
python3 -m http.server --directory "radiation-sim" 8000
# then visit http://localhost:8000/
```

## Notes
- Physics is simplified for educational purposes. Attenuation coefficients are illustrative to show trends.
- Audio starts on your first click due to browser auto-play policies.
