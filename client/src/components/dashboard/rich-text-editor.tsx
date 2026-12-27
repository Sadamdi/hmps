import { useTheme } from '@/lib/theme';
import { useToast } from '@/hooks/use-toast';
import { ALL_IMAGE_ACCEPT } from '@/lib/image-accept';
import { useEffect, useRef } from 'react';

/**
 * Dialog TinyMCE (link, gambar, dll) dirender di luar modal Radix. Tanpa guard ini
 * focus-trap Radix menarik fokus balik sehingga input dialog tidak bisa diedit.
 */
if (typeof document !== 'undefined') {
	const guardKey = '__hmpsTinyFocusGuard';
	if (!(window as any)[guardKey]) {
		(window as any)[guardKey] = true;
		document.addEventListener('focusin', (e) => {
			const t = e.target as Element | null;
			if (t?.closest?.('.tox-tinymce-aux, .tox-dialog-wrap, .tox-dialog')) {
				e.stopImmediatePropagation();
			}
		});
	}
}

interface RichTextEditorProps {
	value: string;
	onChange: (content: string) => void;
	placeholder?: string;
	/** Formulir pengunjung: hanya alat dasar, tanpa bilah menu dan unggah gambar */
	compact?: boolean;
	height?: number;
	beritaId?: string;
	eventId?: string;
	parentEventId?: string;
	/** Endpoint upload gambar khusus (field `file`, respons `{url}` atau `{data:{url}}`) — mis. Karya Mahasiswa */
	uploadEndpoint?: string;
}

export default function RichTextEditor({
	value,
	onChange,
	placeholder = 'Write your content here...',
	compact = false,
	height = 400,
	beritaId,
	eventId,
	parentEventId,
	uploadEndpoint,
}: RichTextEditorProps) {
	const { toast } = useToast();
	// Skin & warna isi editor mengikuti tema situs (gelap: navy, terang: putih)
	const { theme } = useTheme();
	const dark = theme === 'dark';
	const editorRef = useRef<HTMLDivElement>(null);
	// Nilai terbaru (konten bisa datang setelah editor dibuat, mis. data karya / README dimuat belakangan)
	const valueRef = useRef(value);
	valueRef.current = value;
	const editorIdRef = useRef(
		`tinymce-editor-${Math.random().toString(36).slice(2, 11)}`,
	);

	useEffect(() => {
		const loadTinyMCE = async () => {
			// Get API key from environment variable
			const apiKey = import.meta.env.VITE_TINYMCE_API_KEY || 'no-api-key';

			// Load TinyMCE from CDN
			if (!(window as any).tinymce) {
				const script = document.createElement('script');
				script.src = `https://cdn.tiny.cloud/1/${apiKey}/tinymce/6/tinymce.min.js`;
				script.referrerPolicy = 'origin';
				document.head.appendChild(script);

				script.onload = () => {
					initTinyMCE();
				};

				script.onerror = () => {
					createFallbackEditor();
				};
			} else {
				initTinyMCE();
			}
		};

		const createFallbackEditor = () => {
			if (editorRef.current) {
				editorRef.current.innerHTML = `
					<div class="fallback-editor border rounded p-4">
						<div class="mb-2 text-sm text-yellow-600 bg-yellow-50 p-2 rounded">
							⚠️ TinyMCE failed to load. Using basic editor. Please check your API key.
						</div>
						<textarea
							class="w-full border rounded p-3 resize-none"
							style="height: ${height}px"
							placeholder="${placeholder}"
							value="${value}"
						></textarea>
					</div>
				`;

				const textarea = editorRef.current.querySelector(
					'textarea',
				) as HTMLTextAreaElement;
				if (textarea) {
					textarea.value = value;
					textarea.addEventListener('input', (e) => {
						onChange((e.target as HTMLTextAreaElement).value);
					});
				}
			}
		};

		const initTinyMCE = () => {
			if (editorRef.current && (window as any).tinymce) {
				(window as any).tinymce.init({
					target: editorRef.current,
					height: height,
					menubar: !compact,
					statusbar: !compact,
					// Simplified plugins untuk menghindari conflicts
					plugins: [
						'advlist',
						'autolink',
						'lists',
						'link',
						'image',
						'quickbars', // toolbar kontekstual saat gambar diklik
						'charmap',
						'anchor',
						'searchreplace',
						'visualblocks',
						'code',
						'fullscreen',
						'insertdatetime',
						'media',
						'table',
						'help',
						'wordcount',
					],
					// Simplified toolbar
					toolbar: compact
						? 'bold italic underline | bullist numlist | link | undo redo'
						: 'undo redo | formatselect | bold italic underline strikethrough | ' +
						'alignleft aligncenter alignright alignjustify | ' +
						'bullist numlist outdent indent | link image table | ' +
						'imageRotateLeft imageRotateRight imageFlipHorizontal imageFlipVertical imageResetRotation | ' +
						'forecolor backcolor | code fullscreen help',

					// Non-premium image quick toolbar.
					quickbars_image_toolbar:
						'alignleft aligncenter alignright | imageRotateLeft imageRotateRight imageFlipHorizontal imageFlipVertical imageResetRotation | imageoptions',
					quickbars_insert_toolbar: false,
					quickbars_selection_toolbar: false,

					// Aspect ratio gambar tidak boleh dipaksa berubah saat resize manual.
					image_advtab: true,
					image_dimensions: true,
					object_resizing: 'img',

					// CSS fixes untuk mencegah conflicts
					content_style: `
						body {
							font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
							font-size: ${compact ? 16 : 14}px;
							line-height: 1.6;
							margin: ${compact ? 12 : 20}px;
							background: ${dark ? '#0f1430' : 'white'};
							color: ${dark ? '#e2e8f0' : '#1f2937'};
						}
						body[data-mce-placeholder]:not(.mce-visualblocks)::before { color: ${dark ? '#94a3b8' : '#64748b'}; }
						a { color: ${dark ? '#38bdf8' : '#2563eb'}; }
						h1, h2, h3, h4, h5, h6 {
							color: ${dark ? '#ffffff' : '#333'};
							margin-top: 20px;
							margin-bottom: 10px;
						}
						p { margin-bottom: 16px; }
						img { max-width: 100%; height: auto; }
						/* Layar sempit: tabel digeser ke samping, kolom tidak gepeng */
						table { display: block; max-width: 100%; overflow-x: auto; border-collapse: collapse; }
						th, td { min-width: 7rem; vertical-align: top; border: 1px solid ${dark ? '#334155' : '#e5e7eb'}; padding: 6px 8px; }
						pre { max-width: 100%; overflow-x: auto; }
						@media (max-width: 640px) { body { margin: 12px; font-size: 15px; } }
						img.hmps-img-rot-90,
						img.hmps-img-rot-180,
						img.hmps-img-rot-270,
						img.hmps-img-fliph,
						img.hmps-img-flipv {
							display: inline-block;
							transform-origin: center center;
						}
						img.hmps-img-rot-90 { transform: rotate(90deg); }
						img.hmps-img-rot-180 { transform: rotate(180deg); }
						img.hmps-img-rot-270 { transform: rotate(270deg); }
						img.hmps-img-fliph { transform: scaleX(-1); }
						img.hmps-img-flipv { transform: scaleY(-1); }
						img.hmps-img-rot-90.hmps-img-fliph { transform: rotate(90deg) scaleX(-1); }
						img.hmps-img-rot-90.hmps-img-flipv { transform: rotate(90deg) scaleY(-1); }
						img.hmps-img-rot-180.hmps-img-fliph { transform: rotate(180deg) scaleX(-1); }
						img.hmps-img-rot-180.hmps-img-flipv { transform: rotate(180deg) scaleY(-1); }
						img.hmps-img-rot-270.hmps-img-fliph { transform: rotate(270deg) scaleX(-1); }
						img.hmps-img-rot-270.hmps-img-flipv { transform: rotate(270deg) scaleY(-1); }
						img.hmps-img-fliph.hmps-img-flipv { transform: scaleX(-1) scaleY(-1); }
						img.hmps-img-rot-90.hmps-img-fliph.hmps-img-flipv { transform: rotate(90deg) scaleX(-1) scaleY(-1); }
						img.hmps-img-rot-180.hmps-img-fliph.hmps-img-flipv { transform: rotate(180deg) scaleX(-1) scaleY(-1); }
						img.hmps-img-rot-270.hmps-img-fliph.hmps-img-flipv { transform: rotate(270deg) scaleX(-1) scaleY(-1); }
						.mce-content-body { min-height: 300px; }
					`,

					extended_valid_elements:
						'img[src|alt|title|width|height|class|style|data*]',

					// UI fixes untuk mencegah toolbar bugs
					skin: dark ? 'oxide-dark' : 'oxide',
					theme: 'silver',

					// Fix z-index dan positioning issues
					inline: false,
					// fixed_toolbar_container: false, // Removed - causing error

					// Custom image upload handler
					images_upload_handler: async (blobInfo: any, progress: any) => {
						return new Promise(async (resolve, reject) => {
							try {
								const formData = new FormData();
								formData.append(uploadEndpoint ? 'file' : 'image', blobInfo.blob(), blobInfo.filename());

								let endpoint: string;
								if (uploadEndpoint) {
									endpoint = uploadEndpoint;
								} else if (eventId) {
									const targetEventId = eventId || 'temp-' + Date.now();
									formData.append('eventId', targetEventId);
									if (parentEventId)
										formData.append('parentEventId', parentEventId);
									endpoint = '/api/upload/event-content-image';
								} else {
									const targetBeritaId = beritaId || 'temp-' + Date.now();
									formData.append('beritaId', targetBeritaId.toString());
									endpoint = '/api/upload/content-image';
								}

								const response = await fetch(endpoint, {
									method: 'POST',
									body: formData,
									credentials: 'include',
								});

								const data = await response.json().catch(() => ({}));
								if (!response.ok) {
									throw new Error(data?.message || `Upload failed: ${response.statusText}`);
								}
								resolve(data?.data?.url || data.url);
							} catch (error) {
								reject(error);
							}
						});
					},

					// Allow paste images
					paste_data_images: true,

					// File picker for images
					file_picker_types: 'image',
					file_picker_callback: (callback: any, value: any, meta: any) => {
						if (meta.filetype === 'image') {
							const input = document.createElement('input');
							input.setAttribute('type', 'file');
							input.setAttribute('accept', ALL_IMAGE_ACCEPT);

							input.addEventListener('change', async (e: any) => {
								const file = e.target.files[0];
								if (file) {
									try {
										const formData = new FormData();
										formData.append(uploadEndpoint ? 'file' : 'image', file);

										let endpoint: string;
										if (uploadEndpoint) {
											endpoint = uploadEndpoint;
										} else if (eventId) {
											const targetEventId = eventId || 'temp-' + Date.now();
											formData.append('eventId', targetEventId);
											if (parentEventId)
												formData.append('parentEventId', parentEventId);
											endpoint = '/api/upload/event-content-image';
										} else {
											const targetBeritaId = beritaId || 'temp-' + Date.now();
											formData.append('beritaId', targetBeritaId.toString());
											endpoint = '/api/upload/content-image';
										}

										const response = await fetch(endpoint, {
											method: 'POST',
											body: formData,
											credentials: 'include',
										});

										const data = await response.json().catch(() => ({}));
										if (!response.ok) {
											throw new Error(data?.message || `Upload failed: ${response.statusText}`);
										}
										callback(data?.data?.url || data.url, { alt: file.name });
									} catch (error) {
										console.error('❌ File picker upload failed:', error);
									}
								}
							});

							input.click();
						}
					},

					placeholder: placeholder,

					setup: (editor: any) => {
						const ROTATION_CLASSES = [
							'hmps-img-rot-90',
							'hmps-img-rot-180',
							'hmps-img-rot-270',
						];
						const FLIP_CLASSES = ['hmps-img-fliph', 'hmps-img-flipv'];

						const getSelectedImageNode = (): HTMLImageElement | null => {
							const node = editor.selection?.getNode?.();
							return node && node.nodeName === 'IMG'
								? (node as HTMLImageElement)
								: null;
						};

						const getCurrentTransformState = (img: HTMLImageElement) => {
							const className = img.className || '';
							const rotation = className.includes('hmps-img-rot-270')
								? 270
								: className.includes('hmps-img-rot-180')
									? 180
									: className.includes('hmps-img-rot-90')
										? 90
										: 0;
							return {
								rotation,
								scaleX: className.includes('hmps-img-fliph') ? -1 : 1,
								scaleY: className.includes('hmps-img-flipv') ? -1 : 1,
							};
						};

						const applyTransformState = (
							img: HTMLImageElement,
							next: { rotation: number; scaleX: number; scaleY: number },
						) => {
							const normalizedRotation = ((next.rotation % 360) + 360) % 360;
							ROTATION_CLASSES.forEach((cls) =>
								editor.dom.removeClass(img, cls),
							);
							FLIP_CLASSES.forEach((cls) => editor.dom.removeClass(img, cls));

							if (normalizedRotation === 90)
								editor.dom.addClass(img, 'hmps-img-rot-90');
							if (normalizedRotation === 180)
								editor.dom.addClass(img, 'hmps-img-rot-180');
							if (normalizedRotation === 270)
								editor.dom.addClass(img, 'hmps-img-rot-270');

							if (next.scaleX < 0) editor.dom.addClass(img, 'hmps-img-fliph');
							if (next.scaleY < 0) editor.dom.addClass(img, 'hmps-img-flipv');

							editor.nodeChanged();
						};

						const mutateSelectedImage = (
							mutator: (state: {
								rotation: number;
								scaleX: number;
								scaleY: number;
							}) => { rotation: number; scaleX: number; scaleY: number },
						) => {
							const img = getSelectedImageNode();
							if (!img) {
								toast({
									title: 'Pilih gambar dulu',
									description: 'Klik gambar yang ingin diputar atau dibalik.',
									variant: 'destructive',
								});
								return;
							}

							editor.undoManager.transact(() => {
								const currentState = getCurrentTransformState(img);
								const nextState = mutator(currentState);
								applyTransformState(img, nextState);
							});
						};

						editor.ui.registry.addButton('imageRotateLeft', {
							tooltip: 'Putar gambar 90° ke kiri',
							text: 'RotL',
							onAction: () => {
								mutateSelectedImage((state) => ({
									...state,
									rotation: state.rotation - 90,
								}));
							},
						});

						editor.ui.registry.addButton('imageRotateRight', {
							tooltip: 'Putar gambar 90° ke kanan',
							text: 'RotR',
							onAction: () => {
								mutateSelectedImage((state) => ({
									...state,
									rotation: state.rotation + 90,
								}));
							},
						});

						editor.ui.registry.addButton('imageFlipHorizontal', {
							tooltip: 'Balik horizontal',
							text: 'FlipH',
							onAction: () => {
								mutateSelectedImage((state) => ({
									...state,
									scaleX: state.scaleX * -1,
								}));
							},
						});

						editor.ui.registry.addButton('imageFlipVertical', {
							tooltip: 'Balik vertikal',
							text: 'FlipV',
							onAction: () => {
								mutateSelectedImage((state) => ({
									...state,
									scaleY: state.scaleY * -1,
								}));
							},
						});

						editor.ui.registry.addButton('imageResetRotation', {
							tooltip: 'Reset rotasi/balik gambar',
							text: 'Reset',
							onAction: () => {
								mutateSelectedImage(() => ({
									rotation: 0,
									scaleX: 1,
									scaleY: 1,
								}));
							},
						});

						editor.on('init', () => {
							editor.setContent(valueRef.current || '');
						});

						editor.on('Change KeyUp', () => {
							const content = editor.getContent();
							onChange(content);
						});

						// Shortcut untuk formatting cepat
						editor.addShortcut('meta+b', 'Bold', () => {
							editor.execCommand('Bold');
						});

						editor.addShortcut('meta+i', 'Italic', () => {
							editor.execCommand('Italic');
						});

						editor.addShortcut('meta+u', 'Underline', () => {
							editor.execCommand('Underline');
						});

						// Auto-formatting seperti di Google Docs (simplified)
						editor.on('keydown', (e: KeyboardEvent) => {
							if (e.key === ' ') {
								const content = editor.getContent({ format: 'text' });
								const lines = content.split('\n');
								const currentLine = lines[lines.length - 1];

								// Auto bullet list
								if (currentLine.trim() === '-' || currentLine.trim() === '*') {
									e.preventDefault();
									editor.execCommand('InsertUnorderedList');
								}

								// Auto numbered list
								if (
									currentLine.trim() === '1.' ||
									currentLine.trim() === '1)'
								) {
									e.preventDefault();
									editor.execCommand('InsertOrderedList');
								}
							}
						});
					},

					// Mobile responsive
					mobile: {
						toolbar_mode: 'sliding',
					},

					// Performance optimizations
					cache_suffix: '?v=6.8.0',

					// Prevent conflicts
					convert_urls: false,
					remove_script_host: false,

					// Fix potential issues
					browser_spellcheck: true,
					contextmenu: false,
				});
			}
		};

		loadTinyMCE();

		return () => {
			if ((window as any).tinymce && editorRef.current) {
				(window as any).tinymce.remove(editorRef.current);
			}
		};
	}, [beritaId, eventId, parentEventId, dark]);

	// Update content when value prop changes
	useEffect(() => {
		if ((window as any).tinymce && editorRef.current) {
			const editor = (window as any).tinymce.get(editorRef.current.id);
			// Belum selesai inisialisasi → konten dipasang oleh handler 'init' (valueRef); jangan sentuh serializer
			if (!editor || !editor.initialized || editor.removed) return;
			try {
				if (editor.getContent() !== value) editor.setContent(value || '');
			} catch {
				/* editor sedang dibuat ulang (mis. ganti tema) */
			}
		}
	}, [value]);

	/** Panel bantuan/debug hanya jika kunci API belum di-set (status "Not Connected"). */
	const showTinyMceSetupHelp = !import.meta.env.VITE_TINYMCE_API_KEY;

	return (
		<div className="rich-text-editor">
			{/* Container dengan z-index yang tepat */}
			<div
				className="tinymce-container"
				style={{
					position: 'relative',
					zIndex: 1,
					isolation: 'isolate', // CSS containment
				}}>
				<div
					ref={editorRef}
					id={editorIdRef.current}
					style={{
						minHeight: `${height}px`,
						position: 'relative',
					}}
				/>
			</div>

			{showTinyMceSetupHelp && !compact && (
				<div className="text-xs text-muted-foreground mt-2 p-2 bg-muted rounded">
					<div className="mb-1">
						<strong>🔑 API Status:</strong>
						<span className="ml-1 text-red-600">❌ No API Key</span>
					</div>
					<p className="mb-2 text-amber-700 dark:text-amber-300">
						Set environment variable{' '}
						<code className="rounded bg-background px-1">
							VITE_TINYMCE_API_KEY
						</code>{' '}
						lalu build ulang agar TinyMCE memuat dari Tiny Cloud.
					</p>
					<div className="mb-2">
						<button
							type="button"
							onClick={() => {
								const inputs = document.querySelectorAll(
									'.tox-dialog input, .tox-textfield',
								);
								inputs.forEach((input: any) => {
									try {
										input.focus();
									} catch {
										/* noop */
									}
								});
								toast({
									title: 'Debug selesai',
									description:
										'Periksa apakah dialog TinyMCE sekarang berfungsi dengan benar.',
								});
							}}
							className="px-2 py-1 bg-blue-500 text-white text-xs rounded hover:bg-blue-600 mr-2">
							🔍 Debug Toolbar
						</button>
						<button
							type="button"
							onClick={() => {
								const dialogs = document.querySelectorAll('.tox-dialog');
								const inputs = document.querySelectorAll(`
									.tox-dialog input[type="text"],
									.tox-dialog input[type="url"],
									.tox-dialog input[type="email"],
									.tox-dialog textarea,
									.tox-textfield,
									.tox-textarea,
									.tox-dialog .tox-textfield,
									.tox-dialog .tox-textarea
								`);
								const buttons = document.querySelectorAll(
									'.tox-dialog .tox-button',
								);
								inputs.forEach((input: any) => {
									input.removeAttribute('readonly');
									input.removeAttribute('disabled');
									input.disabled = false;
									input.readOnly = false;
								});
								buttons.forEach((button: any) => {
									button.style.setProperty(
										'pointer-events',
										'auto',
										'important',
									);
								});
								if (dialogs.length > 0) {
									toast({
										title: 'Perbaikan dialog diterapkan',
										description: `Memperbaiki ${inputs.length} field dan ${buttons.length} tombol.`,
									});
								} else {
									toast({
										title: 'Tidak ada dialog TinyMCE',
										description:
											'Buka dialog Link atau Image dari toolbar, lalu coba lagi.',
										variant: 'destructive',
									});
								}
							}}
							className="px-2 py-1 border border-border bg-background text-foreground text-xs rounded hover:bg-muted">
							Perbaiki dialog
						</button>
					</div>
					<strong>Pintasan:</strong>
					<span className="ml-2">
						<kbd>Ctrl+B</kbd> Tebal •<kbd>Ctrl+I</kbd> Miring •<kbd>Ctrl+U</kbd>{" "}
						Garis bawah •<kbd>-</kbd>+<kbd>Spasi</kbd> Daftar poin •<kbd>1.</kbd>+
						<kbd>Spasi</kbd> Daftar nomor
					</span>
				</div>
			)}

			{/* Enhanced CSS Override untuk fix conflicts */}
			<style>{`
				/*
					 * Modal Radix memasang pointer-events:none di <body>; dialog, menu, dan popup TinyMCE
					 * dirender di luar modal sehingga mewarisinya (tombol Cancel/Save tidak bisa diklik).
					 */
					.tox-tinymce-aux,
					.tox-tinymce-aux *,
					.tox-dialog-wrap,
					.tox-dialog-wrap *,
					.tox-silver-sink,
					.tox-silver-sink * {
						pointer-events: auto !important;
					}

					/* TinyMCE Z-index fixes */
				.tox-tinymce {
					z-index: 1 !important;
				}

				.tox-toolbar {
					z-index: 1000 !important;
					position: relative !important;
				}

				.tox-menubar {
					z-index: 1000 !important;
					position: relative !important;
				}

				.tox-collection {
					z-index: 10000 !important;
				}

				.tox-dialog {
					z-index: 10001 !important;
				}

				.tox-dialog-wrap {
					z-index: 10001 !important;
				}

				/* CRITICAL: Maximum priority input field fixes */
				.tox-dialog input[type="text"],
				.tox-dialog input[type="url"],
				.tox-dialog input[type="email"],
				.tox-dialog textarea,
				.tox-textfield,
				.tox-textarea,
				.tox-dialog .tox-textfield,
				.tox-dialog .tox-textarea {
					pointer-events: auto !important;
					cursor: text !important;
					background-color: white !important;
					border: 1px solid #ccc !important;
					padding: 8px 12px !important;
					font-size: 14px !important;
					line-height: 1.4 !important;
					color: #333 !important;
					z-index: 10002 !important;
					position: relative !important;
					user-select: text !important;
					-webkit-user-select: text !important;
					-moz-user-select: text !important;
					width: 100% !important;
					box-sizing: border-box !important;
					display: block !important;
					visibility: visible !important;
					opacity: 1 !important;
					border-radius: 4px !important;
					transition: border-color 0.2s, box-shadow 0.2s !important;
				}

				/* Remove disabled state styling */
				.tox-dialog input[type="text"]:disabled,
				.tox-dialog input[type="url"]:disabled,
				.tox-dialog input[type="email"]:disabled,
				.tox-dialog textarea:disabled,
				.tox-textfield:disabled,
				.tox-textarea:disabled,
				.tox-dialog .tox-textfield:disabled,
				.tox-dialog .tox-textarea:disabled {
					pointer-events: auto !important;
					cursor: text !important;
					background-color: white !important;
					opacity: 1 !important;
				}

				/* Remove readonly state styling */
				.tox-dialog input[type="text"][readonly],
				.tox-dialog input[type="url"][readonly],
				.tox-dialog input[type="email"][readonly],
				.tox-dialog textarea[readonly],
				.tox-textfield[readonly],
				.tox-textarea[readonly],
				.tox-dialog .tox-textfield[readonly],
				.tox-dialog .tox-textarea[readonly] {
					pointer-events: auto !important;
					cursor: text !important;
					background-color: white !important;
				}

				/* Focus state styling */
				.tox-dialog input[type="text"]:focus,
				.tox-dialog input[type="url"]:focus,
				.tox-dialog input[type="email"]:focus,
				.tox-dialog textarea:focus,
				.tox-textfield:focus,
				.tox-textarea:focus,
				.tox-dialog .tox-textfield:focus,
				.tox-dialog .tox-textarea:focus {
					outline: none !important;
					border-color: #3b82f6 !important;
					box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2) !important;
				}

				/* Prevent toolbar button conflicts */
				.tox-tbtn {
					pointer-events: auto !important;
				}

				.tox-tbtn:hover {
					background-color: #e8e8e8 !important;
				}

				/* Fix dropdown menus */
				.tox-collection__item {
					pointer-events: auto !important;
				}

				.tox-collection__item:hover {
					background-color: #e8e8e8 !important;
				}

				/* Ensure proper isolation */
				.tinymce-container {
					isolation: isolate;
				}

				/* Force remove any pointer-events: none on inputs */
				.tox-dialog input[readonly],
				.tox-dialog input[disabled] {
					pointer-events: auto !important;
					background: white !important;
					cursor: text !important;
				}
			`}</style>
		</div>
	);
}
