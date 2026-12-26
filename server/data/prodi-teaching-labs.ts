/**
 * Enam laboratorium pengajaran dari situs resmi jurusan (salinan halaman Februari 2026).
 * Halaman sumbernya kemudian dikosongkan, sehingga data ini mengisi kembali laboratorium yang hilang.
 * Setelah tersimpan, isinya bisa diubah seperti biasa di dashboard Prodi.
 */
const IMAGES = 'https://informatika.uin-malang.ac.id/wp-content/uploads/2025/08/';

const lab = (name: string, description: string, ...files: string[]) => {
	const imageUrls = files.map((f) => IMAGES + f);
	return { name, description, imageUrl: imageUrls[0] ?? '', imageUrls };
};

export const TEACHING_LABS = [
	lab(
		'Mobile Programming Laboratory',
		'The laboratory aims to research and develop mobile applications based on Android & iOS Technology. It also serves students on developing skill in mobile programmings particularly on Android & iOS programming. The laboratory is equipped with 20 units of Mac desktop and a set of mobile devices for the purpose of student research works and practicum. It is also hosts the activities of students community on mobile programming (MOCAP).',
		'DSC03815-300x169-1.jpg',
		'DSC03814-300x169-1.jpg',
	),
	lab(
		'Computer Network Laboratory',
		'The laboratory aims to research and develop distributed system. It also serves practical skills on computer network based on OSI Layer. Currently it host the activities of students community on distributed system (ETH0).',
		'DSC03838-300x169-1.jpg',
	),
	lab(
		'Intelligent System Laboratory',
		'The laboratory aims to research and develop methods of artificial intelligent and machine learning in order to support the development of various applications spanning from natural language processing, decision support system to vision and visual perception. The research includes feature extraction, pattern recognition to intelligent and machine learning in order to deal with human and visual perception.',
		'DSC03836-300x169-1.jpg',
	),
	lab(
		'Programming Laboratory',
		'The laboratory aims to develops students skills on basic programming that include procedural, object oriented, data structure, etc. Java programming becomes the core of the material due to its flexibility to deal with different platforms such as web, desktop and mobile. The laboratory also hosts the activities of students community on object oriented programming (FUNJAVA).',
		'sertfikasi-BNSP-300x135-1.jpeg',
	),
	lab(
		'Multimedia & Information Laboratory',
		'The laboratory aims to research and develop graphics & game application. It is equipped with 20 units of PC Intel Core i7, Blender, and Unity. The laboratory hosts the activities of students community on Multimedia (MAMUD).',
	),
	lab(
		'Digital & Robotic Laboratory',
		'The laboratory aims to research and develop control system based on microprocessor/micro-controller, particularly to support the development of IoT (Internet of Thing) and robotics. The laboratory is equipped with Digital Trainer, Workshop Equipment, 3D Printer, IoT and Robotic modules. The laboratory host the activities of students community on Automation and Robotic (ONTAKI).',
	),
];
