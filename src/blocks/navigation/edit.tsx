import type { InterpretedAttributes } from "./attributes";
import type { InterpretedUsedContext } from "./context";
import type { CreateBlockEditProps } from "@atomicsmash/blocks-helpers";
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from "@wordpress/block-editor";
import { Panel, PanelBody, ToggleControl } from "@wordpress/components";
import { __ } from "@wordpress/i18n";
import { useEffect } from "react";

export type BlockEditProps = CreateBlockEditProps<
	InterpretedAttributes,
	InterpretedUsedContext
>;

/**
 * The edit function describes the structure of your block in the context of the
 * editor. This represents what the editor will render when the block is used.
 *
 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-edit-save/#edit
 */
export function Edit({
	clientId,
	attributes: { navId: navIdAttribute, openExpandedSubmenuOnHover },
	setAttributes,
}: BlockEditProps) {
	const navId = navIdAttribute ?? `nav-${clientId}`;
	const blockProps = useBlockProps({
		"data-launchpad-navigation": true,
		"data-nav-id": navId,
		"data-state": "closed",
		"data-is-menu-collapsed": "expanded",
	});
	const innerBlocksProps = useInnerBlocksProps(
		{
			className: "navigation-content",
			"data-navigation-content": true,
			"data-state": "closed",
		},
		{
			orientation: "horizontal",
		},
	);

	useEffect(() => {
		if (navIdAttribute !== navId) {
			setAttributes({ navId: `nav-${clientId}` });
		}
	}, [clientId, navIdAttribute, navId, setAttributes]);

	return (
		<>
			<InspectorControls>
				<Panel>
					<PanelBody title="Submenu settings">
						<ToggleControl
							checked={openExpandedSubmenuOnHover}
							label={"Should the submenu show if on hover?"}
							help={
								"This only affects the expanded menu (not-collapsed) and doesn't interfere with click to open."
							}
							onChange={(newChecked) => {
								setAttributes({ openExpandedSubmenuOnHover: newChecked });
							}}
						/>
					</PanelBody>
				</Panel>
			</InspectorControls>
			<div {...blockProps}>
				<div {...innerBlocksProps}></div>
			</div>
		</>
	);
}
Edit.displayName = "NavigationEdit";
